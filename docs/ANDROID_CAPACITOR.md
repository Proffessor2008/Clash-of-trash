# Android-приложение на Capacitor

Нативная WebView-обёртка для Trash Manal. В отличие от TWA, она не показывает иконку
Android-сплэша: при запуске виден тёмный системный фон, затем полноэкранный загрузочный
экран игры.

## Как устроено

- `capacitor.config.ts`: `appId: com.onrender.clash_of_trash.twa`, `appName: Trash Manal`.
- WebView открывает live-сайт `https://clash-of-trash.onrender.com`; API, WebSocket,
  авторизация и обновления контента работают как в браузере (same-origin).
- Загрузочный экран встроен в `index.html` сайта и показывается сразу после системного
  сплэша, до готовности React.
- `android/app/src/main/res/values/styles.xml`: тема `AppTheme.NoActionBarLaunch`
  использует прозрачную иконку (`splash_blank.png`) и фон `#070a0f` — иконка игры
  в системном сплэше не отображается.
- Пакет использует тот же `applicationId`, что и прежний TWA, но **новый ключ подписи**.
- `dist` также вшивается в `assets/public` (резервная сборка), но при включённом
  `server.url` WebView грузит live-сайт.

## Полноэкранный режим

`MainActivity.java` включает immersive-режим:

- `WindowCompat.setDecorFitsSystemWindows(false)` — контент рисуется под системными панелями;
- `WindowInsetsControllerCompat.hide(systemBars())` — скрыты статус-бар и навигационная панель;
- `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE` — панели появляются только при свайпе от края и снова прячутся;
- `layoutInDisplayCutoutMode = shortEdges` — работа под вырезами камеры;
- `FLAG_KEEP_SCREEN_ON` — экран не гаснет во время боя;
- режим повторно применяется в `onResume` и `onWindowFocusChanged`, чтобы панели не оставались после диалогов.

Android не позволяет полностью запретить системный жест «сверху вниз» обычному приложению — панель может временно появиться при свайпе. Для полного киоск-режима нужны Device Owner / kiosk-права.

## Сборка

Требования: JDK 21, Android SDK (compileSdk 36), Node 20+.

```powershell
npm run cap:sync                  # собрать web и синхронизировать android
cd android
$env:JAVA_HOME = "C:\Program Files\Android\openjdk\jdk-21.0.8"
$env:ANDROID_HOME = "C:\Users\MSI\.bubblewrap\android_sdk"
.\gradlew.bat assembleRelease bundleRelease
```

Готовые файлы:

- `android/app/build/outputs/apk/release/app-release.apk`
- `android/app/build/outputs/bundle/release/app-release.aab`

Из корня: `npm run android:apk` / `npm run android:aab` (Windows).

## Подпись и Google Play

- Ключ: `android/trashmanal.keystore`, alias `trashmanal`.
- Пароли: `android/keystore.properties` (в git не попадает).
- **Сделайте резервную копию** обоих файлов — без них не будет обновлений.
- Ключ новый. Старое TWA-приложение на телефоне нужно удалить (подписи не совпадают).
- Если приложение уже опубликовано в Play с прежним ключом TWA, используйте старый
  `android.keystore` (пропишите его в `keystore.properties`) или запросите сброс
  upload-ключа в Play Console.
- Digital Asset Links для Capacitor не требуется.

## Обновления

Контент загружается с live-сайта, поэтому обновления игры выходят простым деплоем `main`.
Пересборка APK/AAB нужна только при изменении нативных настроек, иконки, темы или версии
(`versionCode`/`versionName` в `android/app/build.gradle`).

## Отличия от TWA

| | TWA | Capacitor |
|---|---|---|
| Системный сплэш | иконка приложения | тёмный фон без иконки |
| Загрузочный экран | после загрузки сайта | после системного сплэша, до React |
| Контент | live-сайт | live-сайт через WebView |
| Digital Asset Links | обязателен | не нужен |
| Обновления | деплой сайта | деплой сайта |
