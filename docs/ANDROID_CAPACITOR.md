# Android-приложение на Capacitor

Нативная WebView-обёртка для Trash Manal. В отличие от TWA, она не показывает иконку
Android-сплэша: при запуске виден тёмный системный фон, затем сразу полноэкранный
загрузочный экран игры.

## Как устроено

- `capacitor.config.ts` — `appId: com.onrender.clash_of_trash.twa`, `appName: Trash Manal`,
  `webDir: dist`. Веб-сборка **вшита в APK**, поэтому загрузочный экран появляется мгновенно.
- В нативном режиме клиент сам обращается к live-серверу:
  `https://clash-of-trash.onrender.com` и `wss://clash-of-trash.onrender.com/ws`
  (`src/net/config.ts`). Обычный сайт продолжает использовать same-origin.
- Сервер разрешает Origin `https://localhost` (Capacitor Android) в CORS и WebSocket.
- `android/app/src/main/res/values/styles.xml`: тема запуска `AppTheme.NoActionBarLaunch`
  использует прозрачную иконку (`splash_blank.png`) и фон `#070a0f`.
- После системного сплэша `index.html` показывает кастомный загрузочный экран,
  который исчезает при готовности React.
- Пакет использует тот же `applicationId`, что и прежний TWA, но **новый ключ подписи**
  (см. ниже).

## Сборка

Требования: JDK 21, Android SDK (platform 36, build-tools 36), Node 20+.

```powershell
# 1. Собрать веб и скопировать в Android-проект
npm run cap:sync

# 2. Собрать APK и AAB
cd android
$env:JAVA_HOME = "C:\Program Files\Android\openjdk\jdk-21.0.8"
$env:ANDROID_HOME = "C:\Users\MSI\.bubblewrap\android_sdk"
.\gradlew.bat assembleRelease bundleRelease
```

Готовые файлы:

- `android/app/build/outputs/apk/release/app-release.apk`
- `android/app/build/outputs/bundle/release/app-release.aab`

Или из корня: `npm run android:apk` / `npm run android:aab` (Windows, `gradlew.bat`).

## Подпись и Google Play

- Ключ: `android/trashmanal.keystore`, alias `trashmanal`.
- Пароли и путь: `android/keystore.properties` (в git не попадает).
- **Сделайте резервную копию** обоих файлов. Без них невозможно выпускать обновления.
- Ключ новый. Если старое TWA-приложение уже установлено на телефоне, его нужно удалить:
  подписи не совпадают. Если приложение уже опубликовано в Play с прежним ключом TWA,
  используйте старый `android.keystore` (пропишите его в `keystore.properties`) или
  запросите сброс upload-ключа в Play Console.
- После первой загрузки AAB включите Play App Signing и сохраните отпечаток ключа.
- Digital Asset Links для Capacitor **не требуется** (это не TWA).

## Обновление контента

Веб-часть вшита в пакет. После изменения сайта:

```powershell
npm run cap:sync
cd android
.\gradlew.bat assembleRelease bundleRelease
```

Затем загрузите новый AAB и поднимите `versionCode`/`versionName` в `android/app/build.gradle`.

## Отличия от TWA

| | TWA | Capacitor |
|---|---|---|
| Системный сплэш | иконка приложения | тёмный фон без иконки |
| Загрузочный экран | после загрузки сайта | встроен в APK, мгновенно |
| Контент | live-сайт | вшитая сборка + live API/WS |
| Digital Asset Links | обязателен | не нужен |
| Обновление | автоматически с сайтом | пересборка APK/AAB |

