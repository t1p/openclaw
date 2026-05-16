# Dry-run diff plan (без применения)

## Цель
Проверить, как будет выглядеть изменение runtime config для `lifespan-pilot-operator`, не применяя его к прод-сервисам.

## 1) Локализовать активный config
1. Определить путь активной конфигурации (env/systemd/container mount).
2. Зафиксировать путь в evidence.
3. Скопировать активный файл в рабочую временную директорию для dry-run.

## 2) Подготовить merged candidate
1. Взять базовый runtime config (копию).
2. Наложить snippet из `candidate-openclaw.config.patch.json5`.
3. Сохранить результат как отдельный файл, например `openclaw.config.candidate.merged.json5`.
4. Не перезаписывать исходный runtime config.

## 3) Сформировать diff (база vs candidate)
1. Сгенерировать unified diff между копией baseline и merged candidate.
2. Убедиться, что изменения касаются только секций:
   - `agents.lifespan-pilot-operator`
   - `bindings.lifespan-pilot-operator`
   - `channels.telegram` (только целевые overrides/topic policy)

## 4) Проверки содержания diff
1. Проверить наличие целевых значений:
   - `chatId: -1003699407982`
   - `topicId: 482`
   - `allowlist/groupAllowFrom: 220794853`
2. Проверить отсутствие raw secrets (например, токенов в явном виде).
3. Проверить сохранение placeholder-ссылок:
   - `<TELEGRAM_ACCOUNT_REF>`
   - `env:TELEGRAM_BOT_TOKEN_LIFESPAN`

## 5) Офлайн-валидации
1. Выполнить доступную в проекте проверку формата/схемы config (lint/schema/type).
2. Проверить, что candidate merge синтаксически корректен.
3. Проверить, что не затронуты нерелевантные агенты/каналы/bindings.

## 6) Команды/проверки (примерный каркас)
```bash
# 1. Подготовка рабочей копии
cp /path/to/active/openclaw.config.json5 /tmp/openclaw.config.baseline.json5

# 2. Merge patch (инструмент зависит от окружения)
# пример: node/json5 script или внутренний merge tool

# 3. Diff
git --no-pager diff --no-index /tmp/openclaw.config.baseline.json5 /tmp/openclaw.config.candidate.merged.json5

# 4. Поиск секретов/ключевых значений
rg -n "TELEGRAM_BOT_TOKEN|token|chatId|topicId|lifespan-pilot-operator|220794853" /tmp/openclaw.config.candidate.merged.json5
```

## 7) Что должно быть в evidence
- Путь к активному runtime config.
- Путь к backup и путь к baseline-копии dry-run.
- Путь к merged candidate.
- Снимок diff (или ссылка на файл diff).
- Результаты валидации config.
- Подтверждение отсутствия raw secrets.
- Подпись оператора, timestamp, итог go/no-go.

## 8) Критерий успешного dry-run
- Diff минимальный и строго целевой.
- Все intake значения присутствуют и корректны.
- Нет секретов в явном виде.
- Есть полный набор evidence для аудита.
