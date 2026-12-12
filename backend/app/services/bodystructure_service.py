import base64
import binascii
import quopri
import re
from email import policy
from email.parser import BytesParser
from email.header import decode_header, make_header
from urllib.parse import unquote
from bs4 import BeautifulSoup
from app import limits as L
from app.services.mime_service import html_to_text

class SectionError(ValueError):
    pass

class PartTooLarge(ValueError):
    pass

def text(value):
    if value is None:
        return ''
    if isinstance(value, bytes):
        return value.decode('utf-8', 'replace')
    return str(value)

def params(values):
    values = values or ()
    return {text(k).lower(): text(v) for k, v in zip(values[::2], values[1::2])}

def filename_from(values):
    # Let the standard email parser handle RFC 2231 continuations.
    raw = 'attachment' + ''.join('; ' + k + '="' + v.replace('\\', '\\\\').replace('"', '\\"').replace('\r', '').replace('\n', '') + '"' for k,v in values.items() if re.fullmatch(r'[a-zA-Z0-9*_-]+', k))
    msg = BytesParser(policy=policy.default).parsebytes(('Content-Disposition: '+raw+'\r\n\r\n').encode('utf-8'))
    name = msg.get_filename() or ''
    try:
        return str(make_header(decode_header(name)))
    except (ValueError, UnicodeError, LookupError):
        return name

def parse_structure(node, section='', parts=None, depth=0, excluded=False):
    if parts is None:
        parts = []
    if depth > 40 or len(parts) >= 2000 or not isinstance(node, (tuple,list)) or not node:
        raise SectionError('Invalid or excessively complex MIME structure')
    # IMAPClient groups multipart children into the first list.
    if isinstance(node[0], (list,tuple)):
        if isinstance(node[0], list) and node[0] and isinstance(node[0][0], (list,tuple)):
            children, tail = node[0], node[1:]
        else:
            i = 0
            while i < len(node) and isinstance(node[i], (tuple,list)):
                i += 1
            children, tail = node[:i], node[i:]
        subtype = text(tail[0]).lower() if tail else 'mixed'
        disp = tail[2] if len(tail) > 2 else None
        blocked = excluded or bool(disp and text(disp[0]).lower() == 'attachment')
        groups = [parse_structure(child, f'{section}.{i}' if section else str(i), parts, depth+1, blocked or (subtype == 'related' and i != 1)) for i,child in enumerate(children,1)]
        if blocked:
            return {}
        # alternative prefers the last supported representation; mixed uses first.
        result = {}
        for group in groups:
            for k,v in group.items():
                if subtype == 'alternative' or k not in result:
                    result[k] = v
        return result
    if len(node) < 7:
        raise SectionError('Invalid MIME leaf')
    major, minor = text(node[0]).lower(), text(node[1]).lower()
    ctype = major+'/'+minor
    p = params(node[2])
    ext = 8 if major == 'text' else 10 if ctype == 'message/rfc822' else 7
    disp = node[ext+1] if len(node) > ext+1 else None
    disposition = text(disp[0]).lower() if disp else ''
    dp = params(disp[1]) if disp and len(disp)>1 else {}
    name = filename_from(dp) or filename_from({k.replace('name','filename',1):v for k,v in p.items() if k.startswith('name')})
    part = dict(id=len(parts)+1, section=section or '1', content_type=ctype, filename=name, disposition=disposition, cid=text(node[3]).strip().strip('<>'), encoding=text(node[5]).lower(), charset=p.get('charset','utf-8'), wire_size=max(0,int(node[6])))
    part['attachment'] = bool(name or disposition=='attachment' or ctype=='message/rfc822' or (major not in ('text',) and not part['cid']))
    parts.append(part)
    if not excluded and disposition != 'attachment' and not name and ctype in ('text/plain','text/html'):
        return {ctype:part}
    return {}

def structure(node):
    parts=[]
    bodies=parse_structure(node, parts=parts)
    return parts,bodies

def fetch_section(client, uid, section, offset, count):
    key=f'BODY[{section}]<{offset}>'.encode()
    item=client.fetch([uid],[f'BODY.PEEK[{section}]<{offset}.{count}>']).get(uid,{})
    data=item.get(key)
    if not isinstance(data,bytes) or len(data)>count:
        raise SectionError(f'Invalid partial FETCH response for {section}')
    return data

def wire_budget(part, limit):
    # Bound encoded input too, including pathological whitespace / QP soft breaks.
    return (limit*3+65536 if part['encoding']=='quoted-printable' else limit*2+65536 if part['encoding']=='base64' else limit+1)

def estimate_size(part):
    n=part['wire_size']
    if part['encoding']=='base64':
        return n*57//78  # estimate for standard MIME 76-column wrapping
    return n

def read_part(client, uid, part, limit, truncate=False):
    budget=wire_budget(part,limit)
    raw=bytearray()
    while len(raw)<budget:
        count=min(L.IMAP_FETCH_CHUNK_SIZE,budget-len(raw))
        chunk=fetch_section(client,uid,part['section'],len(raw),count)
        raw.extend(chunk)
        if len(chunk)<count:
            break
        if len(raw)>=part['wire_size'] and part['wire_size']>0:
            # Probe EOF rather than trust metadata for the limit.
            if len(raw)<budget:
                tail=fetch_section(client,uid,part['section'],len(raw),1)
                if not tail:
                    break
                raw.extend(tail)
    clipped=len(raw)>=budget
    encoding=part['encoding']
    if encoding=='base64':
        clean=re.sub(rb'\s+',b'',raw)
        if clipped:
            clean=clean[:len(clean)//4*4]
        try:
            data=base64.b64decode(clean,validate=True)
        except binascii.Error as exc:
            raise SectionError('Invalid base64 MIME part') from exc
    elif encoding=='quoted-printable':
        data=quopri.decodestring(raw)
    elif encoding in ('','7bit','8bit','binary'):
        data=bytes(raw)
    else:
        raise SectionError('Unsupported transfer encoding')
    clipped=clipped or len(data)>limit
    if clipped and not truncate:
        raise PartTooLarge('MIME part exceeds limit')
    return data[:limit],clipped

def attachment_info(part):
    size=estimate_size(part)
    # For encoded parts exact decoded length is only known after retrieval.
    blocked=(part['wire_size']>wire_budget(part,L.MAX_ATTACHMENT_SIZE) or (part['encoding'] in ('','7bit','8bit','binary') and size>L.MAX_ATTACHMENT_SIZE) or (part['encoding']=='base64' and size>L.MAX_ATTACHMENT_SIZE))
    return dict(id=part['id'],filename=part['filename'] or ('message.eml' if part['content_type']=='message/rfc822' else 'attachment'),content_type=part['content_type'],size=size, size_estimated=part['encoding'] in ('base64','quoted-printable'),blocked=blocked, notice='Вложение превышает допустимый размер или лимит загрузки' if blocked else '')

def read_message(client,uid,item):
    parts,bodies=structure(item.get(b'BODYSTRUCTURE'))
    header=BytesParser(policy=policy.default).parsebytes(item[b'BODY[HEADER]'],headersonly=True)
    notices=[]
    content={}
    for kind,part in bodies.items():
        cap=L.MAX_HTML_BODY_SIZE if kind=='text/html' else L.MAX_TEXT_BODY_SIZE
        try:
            data,clipped=read_part(client,uid,part,cap,True)
        except SectionError:
            notices.append('Часть содержимого письма не удалось декодировать.')
            continue
        try:
            value=data.decode(part['charset'],errors='replace')
        except LookupError:
            value=data.decode('utf-8',errors='replace')
        content[kind]=value
        if clipped:
            notices.append('Содержимое письма сокращено: превышен лимит '+('HTML' if kind=='text/html' else 'текста')+'.')
    html=content.get('text/html','')
    body=content.get('text/plain','')
    if html:
        soup=BeautifulSoup(html,'html.parser')
        by_cid={p['cid']:p for p in parts if p['cid'] and p['content_type'] in ('image/png','image/jpeg','image/gif','image/webp')}
        cache={}
        remaining=L.MAX_INLINE_IMAGES_TOTAL_SIZE
        for img in soup.find_all('img'):
            src=img.get('src','')
            if not isinstance(src,str) or not src.lower().startswith('cid:'):
                continue
            cid=unquote(src[4:]).strip('<>')
            if cid not in cache:
                part=by_cid.get(cid)
                cache[cid]=None
                if part and remaining>0:
                    try:
                        data,_=read_part(client,uid,part,min(remaining,L.MAX_INLINE_IMAGE_SIZE))
                        cache[cid]='data:'+part['content_type']+';base64,'+base64.b64encode(data).decode('ascii')
                    except (PartTooLarge,SectionError):
                        pass
            if cache[cid] and len(cache[cid]) <= remaining * 4 // 3 + 32:
                img['src']=cache[cid]
                remaining=max(0,remaining-(len(cache[cid].split(',',1)[1])*3//4))
            else:
                img.replace_with(soup.new_string('[Встроенное изображение недоступно или превышает лимит]'))
        if not body:
            body=html_to_text(html)
        if notices:
            for notice in notices:
                tag=soup.new_tag('p'); tag.string=notice
                (soup.body or soup).insert(0,tag)
        html=str(soup)
    if notices:
        body='\n'.join(notices)+'\n\n'+body
    def addresses(name):
        return [a.addr_spec for h in header.get_all(name, []) for a in getattr(h, 'addresses', ()) if a.username and a.domain]
    return dict(reply_to_addresses=addresses('Reply-To'), from_addresses=addresses('From'), to_addresses=addresses('To'), cc_addresses=addresses('Cc'), subject=str(header.get('Subject') or '(Без темы)'), **{'from':str(header.get('From',''))}, to=str(header.get('To','')), cc=str(header.get('Cc','')), date=str(header.get('Date','')),body=body,html=html,attachments=[attachment_info(p) for p in parts if p['attachment']],notices=notices)
