# PWA → Android APK / AAB (TWA)

Игра собирается в один HTML-файл и раздаётся по HTTPS, поэтому самый быстрый путь
к `.apk` и `.aab` — Trusted Web Activity (TWA) через Bubblewrap или PWABuilder.
Нативное приложение не переписывается: Android открывает сайт в полноэкранном Chrome
без адресной строки.

## 1. Что уже подготовлено

| Файл | Назначение |
|---|---|
| `public/manifest.json` | имя, short_name, start_url, display standalone, портретная ориентация, иконки 192/512/maskable |
| `public/sw.js` | service worker: network-first для HTML, cache-first для статики, API и /ws не кэшируются |
| `src/main.tsx` | регистрация `/sw.js` только в production |
| `public/icons/*` | 192, 512, maskable 512, apple-touch 180, favicon 64 |
| `index.html` | manifest, theme-color, apple/mobile meta, Open Graph |

После `npm run build` всё попадает в `dist/` рядом с `index.html`.
Сервер раздаёт `dist` и отдаёт `.json`, `.js`, `.png` с правильными MIME-типами.

## 2. Проверка PWA

1. Задеплойте свежий `dist` на HTTPS (Render: `https://clash-of-trash.onrender.com`).
2. Chrome → DevTools → Application → Manifest: манифест без ошибок, иконки 192/512 загружаются.
3. Application → Service Workers: `/sw.js` в статусе activated.
4. Lighthouse → PWA: установка доступна, офлайн-оболочка работает.
5. На Android в Chrome появится «Установить приложение».

## 2.1 Загрузочный экран

В `index.html` встроен полноэкранный загрузочный экран (эмблема реактора, статус, прогресс и
тактические подсказки). Он показывается **до** монтирования React и плавно исчезает, когда
приложение готово (`window.__TM_LOADER__.ready()` вызывается из `src/main.tsx`).
Также обновлён service worker (`trash-manal-v3`), чтобы установленные PWA получили новый экран.

Важно про APK/TWA: Android 12+ **всегда** сначала показывает системный сплэш с иконкой
приложения, и TWA не позволяет заменить его произвольным экраном. Сразу после системного
сплэша открывается наш полноэкранный загрузочный экран. Если нужен кастомный экран
с самого первого кадра без иконки Android — нужен нативный WebView-враппер (например,
Capacitor) вместо TWA.

## 3. Требования для сборки

- Node.js 20+.
- JDK 17 (`JAVA_HOME`).
- Android SDK Command-line Tools, Build Tools и Platform 34+ (`ANDROID_HOME`).
- Bubblewrap:

```powershell
npm install -g @bubblewrap/cli
bubblewrap doctor
```

## 4. Инициализация TWA

```powershell
mkdir android-twa
cd android-twa
bubblewrap init --manifest https://clash-of-trash.onrender.com/manifest.json
```

Ответы мастера:

| Вопрос | Значение |
|---|---|
| Application name | Trash Manal |
| Short name | Trash Manal |
| Application ID | `com.onrender.clash_of_trash.twa` |
| Display mode | standalone |
| Orientation | portrait |
| Theme color | `#060913` |
| Background color | `#060913` |
| Signing key | новый файл `android.keystore`, alias `android` |

Пароль и `android.keystore` сохраните: они нужны для обновлений в Google Play.
Файл `twa-manifest.json` можно закоммитить без паролей.

## 5. Digital Asset Links (обязательно)

Без этого TWA откроется с адресной строкой Chrome.

1. Получите SHA-256 отпечаток ключа:

```powershell
keytool -list -v -keystore android.keystore -alias android
```

Нужна строка `SHA256:` вида `AA:BB:CC:...:99`.

2. Создайте `public/.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.onrender.clash_of_trash.twa",
      "sha256_cert_fingerprints": ["AA:BB:CC:...:99"]
    }
  }
]
```

Шаблон: [assetlinks.example.json](assetlinks.example.json).

3. Пересоберите и задеплойте сайт:

```powershell
npm run build
```

4. Проверьте, что файл доступен как JSON:

```text
https://clash-of-trash.onrender.com/.well-known/assetlinks.json
```

5. Проверка ассоциации:
- https://developers.google.com/digital-asset-links/tools/generator
- https://play.google.com/store/apps/details?id=com.onrender.clash_of_trash.twa после публикации.

Если включено Play App Signing, Google переподписывает AAB своим ключом.
Добавьте в `sha256_cert_fingerprints` оба отпечатка: upload-key и App signing key
(Play Console → Release → Setup → App integrity).

## 6. Сборка APK и AAB

В папке `android-twa`:

```powershell
bubblewrap build
```

Результат:

- `app-release-signed.apk` — установить на телефон;
- `app-release-bundle.aab` — загрузить в Google Play Console.

```powershell
adb install -r app-release-signed.apk
```

## 7. Публикация в Google Play

1. Play Console → Create app → загрузить `.aab` в Internal testing.
2. Заполнить карточку: иконка 512×512, feature graphic 1024×500, скриншоты, описание, рейтинг.
3. Data safety: e-mail/ник, игровая статистика, покупки (если появятся).
4. Пройти closed testing (для новых личных аккаунтов Google).
5. Production → rollout.

## 8. Альтернатива: PWABuilder

1. Открыть https://www.pwabuilder.com/.
2. Ввести URL сайта, дождаться оценки PWA.
3. Package for stores → Android → скачать пакет.
4. Там же сгенерировать `assetlinks.json` и подставить SHA-256.
5. Собрать APK/AAB или скачать готовый пакет.

## 9. Обновления

- Сайт обновляется деплоем; приложение подхватывает новую версию при следующем запуске.
- HTML отдаётся network-first, старый кэш не залипает.
- При изменении стратегии SW поднимите `CACHE_VERSION` в `public/sw.js`.
- `appVersionCode` увеличивайте только при публикации нового AAB.

## 10. Частые ошибки

| Симптом | Причина |
|---|---|
| TWA с адресной строкой | нет или неверный `assetlinks.json`, не тот SHA-256/package name |
| Нет кнопки установки | нет HTTPS, SW не активирован или нет иконки 512 |
| Белый экран после обновления | старый HTML в SW; очистите данные сайта, проверьте network-first |
| Play отклоняет AAB | не заполнены Data safety/рейтинг или не пройден closed testing |
| Приложение не открывает API | `start_url` и `scope` должны быть `/`, сертификат валиден |
