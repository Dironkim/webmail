import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from imapclient.exceptions import IMAPClientError, LoginError
from app.api.dependencies import require_session
from app.services.imap_service import imap_connection

router = APIRouter(prefix='/api/messages', tags=['Messages'])
logger = logging.getLogger(__name__)


class MessageAction(BaseModel):
    folder: str = Field(min_length=1, max_length=1024)
    uidvalidity: int = Field(ge=1)
    uids: list[int] = Field(min_length=1, max_length=100)
    action: Literal['seen', 'unseen', 'flag', 'unflag', 'move', 'trash', 'junk', 'restore', 'delete']
    destination: str | None = Field(default=None, max_length=1024)


def special_folder(folders, flag, names):
    matches = [name for name, flags in folders.items() if flag in flags]
    if len(matches) == 1:
        return matches[0]
    if len(matches) > 1:
        raise HTTPException(409, 'Найдено несколько специальных папок. Выберите папку вручную.')
    matches = [name for name in folders if name.casefold() in names]
    if len(matches) == 1:
        return matches[0]
    raise HTTPException(409, 'Не удалось однозначно определить специальную папку.')


@router.post('/actions')
def change_messages(request: MessageAction, response: Response, session: dict = Depends(require_session)):
    response.headers['Cache-Control'] = 'no-store'
    uids = sorted(set(request.uids))
    if any(uid < 1 or uid > 4294967295 for uid in uids):
        raise HTTPException(400, 'Некорректный UID письма')
    try:
        with imap_connection(session['email'], session['password']) as client:
            client.use_uid = True
            info = client.select_folder(request.folder)
            if info.get(b'UIDVALIDITY') != request.uidvalidity:
                raise HTTPException(409, 'Папка изменилась. Обновите список.')
            if info.get(b'READ-ONLY') is not None:
                raise HTTPException(403, 'Папка доступна только для чтения')
            if not set(uids).issubset(client.fetch(uids, ['FLAGS'])):
                raise HTTPException(409, 'Некоторые письма уже отсутствуют. Обновите список.')
            action = request.action
            if action in ('seen', 'unseen', 'flag', 'unflag'):
                flag = b'\\Seen' if action in ('seen', 'unseen') else b'\\Flagged'
                method = client.add_flags if action in ('seen', 'flag') else client.remove_flags
                method(uids, [flag], silent=True)
                return {'success': True}

            folders = {}
            for flags, _, name in client.list_folders():
                normalized = {f.decode('ascii', 'replace').lower() if isinstance(f, bytes) else str(f).lower() for f in flags}
                if '\\noselect' not in normalized:
                    folders[name] = normalized
            trash_names = {'trash', 'deleted items', 'корзина', 'удалённые', 'удаленные'}
            if action in ('trash', 'delete', 'restore'):
                trash = special_folder(folders, '\\trash', trash_names)
                if action == 'trash':
                    destination = trash
                else:
                    if request.folder != trash:
                        raise HTTPException(400, 'Операция доступна только в корзине')
                    destination = request.destination or 'INBOX'
            elif action == 'junk':
                destination = special_folder(folders, '\\junk', {'spam', 'junk', 'спам'})
            else:
                destination = request.destination

            if action == 'delete':
                if not client.has_capability('UIDPLUS'):
                    raise HTTPException(409, 'Сервер не поддерживает безопасное выборочное удаление (UIDPLUS).')
                client.add_flags(uids, [b'\\Deleted'], silent=True)
                client.uid_expunge(uids)
                return {'success': True}

            if destination not in folders or destination == request.folder:
                raise HTTPException(400, 'Выберите другую доступную папку')
            if client.has_capability('MOVE'):
                client.move(uids, destination)
            else:
                # Never use unrestricted EXPUNGE: it could delete unrelated messages.
                if not client.has_capability('UIDPLUS'):
                    raise HTTPException(409, 'Сервер не поддерживает безопасное перемещение (MOVE или UIDPLUS).')
                client.copy(uids, destination)
                client.add_flags(uids, [b'\\Deleted'], silent=True)
                client.uid_expunge(uids)
            return {'success': True, 'destination': destination}
    except LoginError:
        raise HTTPException(401, 'Необходимо повторно войти в почту')
    except (OSError, IMAPClientError):
        logger.exception('Message action failed')
        raise HTTPException(503, 'Не удалось подтвердить операцию. Проверьте обе папки перед повтором.')
