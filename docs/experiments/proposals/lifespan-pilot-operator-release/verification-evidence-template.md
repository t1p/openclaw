# Verification evidence template — LifeSpan Pilot Operator

## Метаданные
- Оператор:
- Дата:
- Время (UTC):
- Окружение:
- Change / Ticket ID:

## Таблица проверок
| # | Проверка | Command | Expected | Actual | Status (PASS/FAIL) | Timestamp (UTC) | Operator |
|---|----------|---------|----------|--------|--------------------|-----------------|----------|
| 1 | Локализован active runtime config | `...` | Найден точный путь к активному config |  |  |  |  |
| 2 | Создан backup | `...` | Backup создан и читается |  |  |  |  |
| 3 | Проверен secret ref | `...` | Есть `env:TELEGRAM_BOT_TOKEN_LIFESPAN`, нет raw token |  |  |  |  |
| 4 | Проверен accountRef | `...` | Используется корректный ref (без секрета в явном виде) |  |  |  |  |
| 5 | Проверен topic isolation | `...` | `chatId=-1003699407982`, `topicId=482`, isolation=true |  |  |  |  |
| 6 | Проверена allowlist policy | `...` | Разрешён только `220794853` |  |  |  |  |
| 7 | Сформирован dry-run diff | `...` | Diff только целевых секций |  |  |  |  |
| 8 | Валидация config | `...` | Валидация успешна |  |  |  |  |
| 9 | Smoke-test (без запуска прод-сервисов) | `...` | Поведение соответствует ожиданиям |  |  |  |  |
| 10 | Go/No-Go решение | `...` | Решение обосновано evidence |  |  |  |  |

## Артефакты
- Путь к baseline config copy:
- Путь к merged candidate:
- Путь к diff-файлу/вставке:
- Путь к backup:
- Ссылки на логи/скриншоты (если есть):

## Итог
- Решение: GO / NO-GO
- Обоснование:
- Подпись оператора:
