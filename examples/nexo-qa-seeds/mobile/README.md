# Mobile QA

Usá Node.js 24 y npm 10 o superior. Ejecutá `npm ci` y `npm test` para verificar la configuración de Android e iOS.

Para la primera auditoría, seguí la [guía de pruebas móviles](testing.md).

Los overrides fijan versiones corregidas de `glob` para la configuración de WebdriverIO, `css-what` para los selectores de Cheerio y `minimatch` para el archivado. Revisalos cuando esos paquetes admitan las versiones corregidas en sus propios rangos.

Para probar el formulario necesitás la [app de demostración de WebdriverIO](https://github.com/webdriverio/native-demo-app/releases) para tu plataforma. Prepará Appium 3 en la máquina del dispositivo. Android requiere el SDK, Java y un dispositivo o emulador con depuración disponible. Para iOS usá macOS, Xcode y un simulador o dispositivo compatible. Instalá el driver de tu plataforma con `appium driver install uiautomator2` o `appium driver install xcuitest`. Iniciá el servidor con `appium --address 127.0.0.1`.

Definí `QA_PLATFORM` (Android o iOS), `QA_DEVICE` (nombre del dispositivo) y `QA_APP` (ruta absoluta al APK o la aplicación iOS en el servidor). Con varios dispositivos, definí también `QA_UDID`. Si el servidor escucha en otra dirección, definí `QA_APPIUM_URL`. Ejecutá `npm run test:device` para abrir Forms, escribir y comprobar el texto mostrado.

[Requisitos de Appium 3](https://appium.io/docs/en/3.0/quickstart/requirements/) · [UiAutomator2](https://github.com/appium/appium-uiautomator2-driver) · [XCUITest](https://appium.github.io/appium-xcuitest-driver/latest/)
