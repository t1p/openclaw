# Preflight checklist — LifeSpan Pilot Operator

## 1) Найти активный runtime config
- [ ] Определить источник активной конфигурации (`OPENCLAW_CONFIG`, systemd unit, container env, mounted config).
- [ ] Зафиксировать абсолютный путь к активному config-файлу.
- [ ] Убедиться, что найден именно runtime config, а не шаблон/manifest.

## 2) Сделать резервную копию
- [ ] Создать backup активного config с timestamp (например `*.bak-YYYYMMDD-HHMMSS`).
- [ ] Проверить, что backup читается и не пустой.
- [ ] Зафиксировать путь к backup в evidence.

## 3) Проверить secret/account references
- [ ] Подтвердить наличие и корректность `accountRef` (placeholder в кандидатном patch должен быть заменён только при применении).
- [ ] Подтвердить наличие `env:TELEGRAM_BOT_TOKEN_LIFESPAN` в целевом окружении.
- [ ] Убедиться, что в diff не появляется raw token/секрет.

## 4) Проверить Telegram topic isolation
- [ ] Проверить `chatId = -1003699407982`.
- [ ] Проверить `topicId = 482`.
- [ ] Проверить включённый `topicIsolation: true`.
- [ ] Проверить политику допуска: `groupAllowFrom`/`allowlist` включает только `220794853`.

## 5) Валидация конфигурации (без запуска прод-сервисов)
- [ ] Выполнить локальную/офлайн валидацию структуры config (lint/schema/type checks, если доступны).
- [ ] Проверить отсутствие конфликтов ключей `agents`, `bindings`, `channels`.
- [ ] Проверить, что добавление касается только `lifespan-pilot-operator` и связанных telegram-override.

## 6) Smoke-test сценарии (dry-run / безопасная проверка)
- [ ] Подготовить тестовые входы без отправки в прод-обработку.
- [ ] Подтвердить, что маршрутизация ожидается только в topic `482`.
- [ ] Подтвердить, что сообщения вне allowlist должны блокироваться политикой.

## 7) Red-flag сценарии
- [ ] Обнаружен raw secret/token в файлах или diff.
- [ ] Найдены изменения вне области `lifespan-pilot-operator`.
- [ ] Topic isolation отключён или не задан.
- [ ] Allowlist расширен сверх `220794853` без явного согласования.
- [ ] Невозможно восстановить backup.

## 8) Критерии go / no-go
### Go
- [ ] Backup создан и проверен.
- [ ] Secret refs валидны, raw secrets отсутствуют.
- [ ] Diff ограничен целевыми секциями.
- [ ] `chatId/topicId/allowlist` соответствуют intake значениям.
- [ ] Все шаги evidence заполнены.

### No-go
- [ ] Любой red-flag не устранён.
- [ ] Нет подтверждения rollback-процедуры.
- [ ] Нет воспроизводимой dry-run проверки.
