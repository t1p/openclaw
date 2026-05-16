# Rollback notes — LifeSpan Pilot Operator

## Назначение
Откатить включение `lifespan-pilot-operator` без изменения других прод-настроек.

## 1) Предусловия
- Доступен валидный backup активного runtime config.
- Зафиксирован путь к backup.
- Останов действий на этапе rollout подтверждён оператором.

## 2) Что откатываем
Удалить/отменить только изменения, относящиеся к:
- `agents.lifespan-pilot-operator`
- `bindings.lifespan-pilot-operator`
- `channels.telegram` overrides для `chatId=-1003699407982` и `topicId=482`

## 3) Способ отката (приоритетный)
1. Восстановить runtime config из backup-файла.
2. Проверить checksum/размер восстановленного файла.
3. Убедиться, что восстановлена версия до rollout.

## 4) Способ отката (точечный, если backup недоступен)
1. Удалить `lifespan-pilot-operator` из `agents`.
2. Удалить `lifespan-pilot-operator` из `bindings`.
3. Удалить соответствующие topic overrides из `channels.telegram`.
4. Провести офлайн-валидацию config после правок.

## 5) Пост-rollback проверки
- Проверить, что gateway читает корректный конфиг (без перезапуска сервисов в рамках этого пакета).
- Проверить, что в конфиге отсутствует `lifespan-pilot-operator`.
- Проверить, что отсутствуют ответы/маршрутизация в topic `482` для данного оператора.
- Проверить отсутствие остаточных policy allowlist для `220794853` в удалённом контексте.

## 6) Критерии успешного отката
- Конфигурация идентична pre-rollout backup (или эквивалентна по diff).
- Нет активных binding/channel overrides для `lifespan-pilot-operator`.
- Проверки gateway и topic-поведения отражены в evidence.

## 7) Инцидентные примечания
Если rollback неудачен:
- Эскалировать в on-call согласно operational process.
- Зафиксировать блокирующий шаг, лог ошибки, timestamp.
- Заморозить дальнейшие изменения до завершения разбирательства.
