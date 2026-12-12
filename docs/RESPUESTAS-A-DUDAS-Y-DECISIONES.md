Revisé el **archivo actual de `DUDAS-Y-DECISIONES.md`**, no una versión anterior. Actualmente el documento ya considera implementados el escaneo Wi-Fi y el AP derivado de MAC, y deja como pendientes principales V8, V9 y servidor central. 

Además, contrasté las decisiones técnicas más sensibles con documentación actual de PostgreSQL y Espressif: PostgreSQL soporta particionado declarativo por rango, ESP-TLS soporta validación por CA/bundle y Espressif recomienda TLS para comunicaciones externas; PCNT es precisamente el periférico destinado al conteo de pulsos. ([PostgreSQL][1])

## Decisiones que propongo dejar cerradas

### 1. Retención de históricos

**Decisión:**

```text
Crudo:             30 días
Agregado 5 min:     1 año
Agregado 1 hora:    5 años
Agregado diario:    configurable / preferentemente permanente
```

Usar **particionado nativo de PostgreSQL por mes** sobre `timestamp`.

No recomiendo que el sistema dependa solamente de un `DELETE` masivo. PostgreSQL está diseñado para trabajar con particiones declarativas y permite administrar grandes volúmenes separándolos físicamente por partición. ([PostgreSQL][1])

### Estructura

```text
sensor_readings
├── 2026_09
├── 2026_10
├── 2026_11
└── ...
```

Agregar:

```text
source
sequence
status
quality
```

Y mantener:

```text
timestamp
sensor_id
value
unit
```

### Job

El servidor ejecutará periódicamente:

```text
1. Detectar datos > 30 días
2. Agregar a 5 min
3. Agregar a 1 h
4. Generar/actualizar agregados diarios
5. Verificar integridad
6. Eliminar únicamente el crudo que ya tenga agregación válida
7. Registrar resultado
```

**Importante:** no borrar primero y agregar después.

---

# 2. VPD y variables calculadas

Acá haría una modificación importante respecto de la propuesta original.

### Decisión final: cálculo dual

**El ESP32 debe calcular VPD si el VPD participa de una automatización local.**

**El servidor también debe calcularlo para históricos, gráficos y análisis.**

Por lo tanto:

```text
                 Temperatura
                     +
                  Humedad
                     │
          ┌──────────┴──────────┐
          ▼                     ▼
       ESP32                  Server
          │                     │
          ▼                     ▼
   VPD para control       VPD histórico
```

Esto respeta el principio fundamental del proyecto:

> El servidor nunca debe ser necesario para una función automática crítica.

### Arquitectura recomendada

Crear:

```text
CalculatedVariableEngine
```

con variables como:

```text
VPD
DewPoint
AbsoluteHumidity
HeatIndex
ET0
```

Y utilizar una definición común de las fórmulas.

Ejemplo:

```text
Temperature
Humidity
      ↓
CalculatedVariableEngine
      ↓
VPD
DewPoint
```

El servidor puede recalcular las variables para verificar consistencia.

**No haría que el servidor sea la única fuente del VPD.**

---

# 3. Sunrise / Sunset

### Decisión: sí, agregar ubicación al invernadero

La tabla `greenhouses` debe tener:

```text
latitude
longitude
elevation
timezone
```

El archivo actual ya contempla `latitude`, `longitude` y `timezone`; agregaría `elevation` como parte definitiva del modelo. 

Esto permite posteriormente:

```text
sunrise
sunset
civil_dawn
civil_dusk
solar_noon
```

Y habilita automatizaciones como:

```text
Encender luces 30 min antes del amanecer
Cerrar techo después del atardecer
Modificar fotoperiodo
```

### Importante

No guardar `sunrise` y `sunset` como configuración permanente.

Deben calcularse dinámicamente según:

```text
latitude
longitude
date
timezone
```

---

# 4. Estación meteorológica externa

Acá recomiendo **no elegir una única fuente**.

Crear:

```text
WeatherManager
```

con adapters:

```text
WeatherManager
│
├── OpenMeteoAdapter
├── MQTTWeatherAdapter
├── ModbusWeatherAdapter
└── RESTWeatherAdapter
```

### Fuente predeterminada para pronóstico

**Open-Meteo**.

Su API utiliza latitud/longitud y permite obtener variables meteorológicas horarias, incluyendo temperatura, humedad, precipitación, viento, evapotranspiración y VPD. ([Open Meteo][2])

Pero Open-Meteo **no debe representar una estación física**.

Debe existir una distinción:

```text
FORECAST
OBSERVATION
```

Ejemplo:

```text
Weather
├── Forecast
│    └── OpenMeteo
│
└── Observation
     ├── Davis
     ├── Modbus
     └── MQTT
```

Esto es importante para no mezclar:

> "Está lloviendo"

con:

> "Hay 70 % de probabilidad de lluvia".

---

# 5. MQTT de estación meteorológica

Definir desde ahora una estructura estándar:

```text
greenhouse/{greenhouse_id}/weather/{source}/state
greenhouse/{greenhouse_id}/weather/{source}/telemetry
greenhouse/{greenhouse_id}/weather/{source}/status
```

Ejemplo:

```text
greenhouse/greenhouse-001/weather/davis/telemetry
```

Payload:

```json
{
  "timestamp": "2026-09-29T15:00:00Z",
  "temperature": 24.3,
  "humidity": 68.2,
  "pressure": 1012.4,
  "wind_speed": 12.4,
  "wind_direction": 180,
  "rain_rate": 0.0
}
```

Para una estación propia:

```text
weather/custom-001
```

El servidor no debe asumir que el fabricante es Davis.

---

# 6. AP derivado de MAC

Acá **no implementaría la contraseña derivada de MAC**.

El archivo actual ya indica que el AP por MAC está implementado. 

### SSID

Sí:

```text
INVERNADERO-XXXXXX
```

donde `XXXXXX` deriva del identificador del dispositivo.

### Password

No:

```text
password = hash(MAC)
```

porque el MAC puede ser conocido y eso hace que el secreto sea derivable.

### Mejor diseño

En el primer arranque:

```text
Device UID
    ↓
Generación de credencial aleatoria
    ↓
Guardar credencial
    ↓
Mostrar mediante:
    ├── etiqueta
    ├── QR
    └── interfaz de commissioning
```

Y para recuperación:

```text
Factory Reset
+
Botón físico
+
Procedimiento de commissioning
```

La credencial debe almacenarse de forma protegida. ESP-IDF dispone de NVS Encryption para proteger datos almacenados en NVS. ([Espressif Systems][3])

---

# 7. Escaneo Wi-Fi

### Decisión: mantenerlo implementado y no priorizarlo

El documento actual ya dice que:

```text
escaneo WiFi
AP por MAC
```

están implementados. 

Por lo tanto:

**No lo pondría dentro del próximo sprint de V8.**

Sí debe quedar como funcionalidad estable de:

```text
NetworkManager
```

y utilizarse en:

```text
WiFi configuration
Commissioning
Diagnostics
```

---

# 8. Autenticación de la web local

### Decisión: sí, obligatoria

El estado actual indicado por el documento debe evolucionar desde:

```text
Web local abierta
```

a:

```text
Web local autenticada
```



Pero no limitaría el diseño a:

```text
admin / admin
```

### Primer arranque

```text
Device
 ↓
Commissioning
 ↓
Crear contraseña de administrador
 ↓
Guardar credencial
 ↓
Web protegida
```

### Usuarios

Inicialmente:

```text
ADMIN
```

Más adelante:

```text
ADMIN
OPERATOR
VIEWER
```

El firmware no necesita replicar todo el RBAC del servidor desde el primer día.

---

# 9. TLS en ESP32

Acá cambiaría la decisión original de:

> "LAN primero, TLS después."

### Nueva decisión

**La arquitectura debe estar preparada para TLS desde ahora, pero no necesariamente debe ser requisito para toda comunicación local durante V8.**

Separaría:

```text
Local HTTP
```

de:

```text
Central HTTPS
MQTT TLS
OTA HTTPS
```

Para comunicaciones externas:

```text
ESP32
  ↓ TLS
Server
```

Debe ser obligatorio.

ESP-TLS permite validación mediante CA, certificado/bundle y otros mecanismos; además Espressif recomienda TLS para comunicaciones externas y OTA. ([Espressif Systems][4])

### Roadmap

```text
V8
├── TLS abstraction
├── HTTPS client
├── CA validation
└── MQTT TLS preparation

V9
├── mTLS
├── device certificates
└── certificate rotation
```

No recomiendo bloquear V8 esperando tener todo el sistema de PKI/mTLS.

---

# 10. Registro automático MQTT

### Decisión: sí, pero NO aceptar automáticamente cualquier dispositivo

La propuesta:

```text
primer mensaje → auto-registro
```

es demasiado permisiva.

Usaría:

```text
DISCOVERED
   ↓
PENDING
   ↓
COMMISSIONED
   ↓
ACTIVE
```

Y además:

```text
BLOCKED
REVOKED
```

### Flujo

```text
ESP32
 ↓
discovery
 ↓
Servidor
 ↓
PENDING
 ↓
Administrador aprueba
 ↓
COMMISSIONED
 ↓
Credenciales/certificado
 ↓
ACTIVE
```

Para una instalación local pequeña puede existir:

```text
AUTO-COMMISSION
```

pero debe ser una opción explícita.

---

# 11. Device ID

El `device_id` debe ser estable.

No recomiendo utilizar solamente:

```text
MAC address
```

como identidad lógica.

Usaría:

```text
device_id
device_uid
hardware_id
```

Por ejemplo:

```text
device_id:
greenhouse-esp32-0001

device_uid:
UID criptográficamente estable

hardware:
ESP32-S3
```

El MAC queda como atributo de hardware.

---

# 12. Device Shadow

El archivo actual indica:

```text
desired
reported
```

y propone agregar:

```text
actual
```

Estoy de acuerdo. 

Pero definiría claramente cada estado:

```text
desired
```

Lo que el servidor/usuario quiere.

```text
reported
```

Lo que el dispositivo informa que tiene configurado.

```text
actual
```

Lo que realmente está sucediendo físicamente.

Ejemplo:

```text
desired:
pump = ON

reported:
pump = ON

actual:
pump = OFF
```

Esto permite detectar:

```text
falla de relé
protección activada
bomba sin alimentación
interlock
```

---

# 13. Contraseñas del servidor

### Decisión: mantener `password_hash()`

No guardar contraseñas reversibles.

Modelo:

```text
password_hash()
```

y posteriormente agregar:

```text
MFA/TOTP
```

El archivo actual ya contempla las tablas necesarias para MFA/sesiones/tokens. 

### Roadmap

```text
V8 Server
├── password_hash
├── JWT
└── sesiones

V9 Server
├── TOTP
├── refresh tokens
├── session management
└── recovery
```

No agregaría OAuth como dependencia obligatoria ahora.

---

# 14. MFA

### Decisión: sí, pero V9 del servidor

No es necesario bloquear el desarrollo actual.

Implementar:

```text
user_mfa
sessions
refresh_tokens
```

y luego:

```text
TOTP
```

Para acciones críticas:

```text
Delete device
Factory reset
OTA
Change administrator
Change security
```

podrá requerirse reautenticación/MFA.

---

# 15. Elevación del invernadero

Agregar definitivamente:

```text
greenhouses.elevation
```

Quedaría:

```text
latitude
longitude
elevation
timezone
```

Esto será útil para:

* meteorología;
* sunrise/sunset;
* presión atmosférica;
* ET0;
* VPD;
* modelos meteorológicos.

---

# 16. PCNT

### Decisión: implementar en V8/V9 como `PulseCounterManager`

Actualmente se utilizan interrupciones + `millis()`.

La migración recomendada es:

```text
PulseCounterManager
```

con:

```text
Flow
Rain
Wind
Pulse sensors
```

El periférico PCNT está específicamente diseñado para contar flancos de señales y dispone de filtrado de glitches; Espressif también mantiene un driver moderno de PCNT y considera obsoleto el driver legacy. ([Espressif Systems][5])

### Arquitectura

```text
PulseCounterManager
│
├── FlowMeter
├── RainGauge
└── Anemometer
```

No hacer un driver PCNT diferente para cada sensor.

---

# 17. Modbus

La decisión actual es correcta:

> No existe autodiscovery universal de Modbus.

Por lo tanto:

```text
Scan
 ↓
Detectar dirección
 ↓
Leer registros conocidos
 ↓
Vendor/Product ID
 ↓
Commissioning
 ↓
SensorProfile
 ↓
SensorInstance
```

La arquitectura:

```text
SensorDriver
      ↓
SensorProfile
      ↓
SensorInstance
      ↓
Measurement
```

es la que mantendría.

---

# 18. CAN / TWAI

No implementaría CAN dentro del primer bloque V8.

Dejaría preparada la abstracción:

```text
BusManager
├── I2C
├── SPI
├── UART
├── RS485
└── CAN/TWAI
```

y posteriormente:

```text
CANManager
```

con transceptor externo.

Esto es especialmente importante porque **TWAI no significa que el ESP32 pueda conectarse directamente al bus CAN físico**: se necesita transceptor.

---

# 19. 74HC595

Mantener la corrección conceptual:

```text
74HC595 ≠ PWM hardware
```

Puede utilizarse para:

```text
digital outputs
```

y eventualmente:

```text
software/timed PWM
```

para aplicaciones de baja exigencia.

Para PWM real:

```text
LEDC
MCPWM
PWM driver
```

según el caso.

No documentarlo como:

```text
74HC595 hardware PWM
```

---

# 20. V8 — decisión arquitectónica principal

Con todas estas decisiones, considero que **V8 debería convertirse en la base de la plataforma configurable**, no simplemente en otra versión del firmware.

La arquitectura objetivo debería ser:

```text
                         CORE
                          │
             ┌────────────┼────────────┐
             │            │            │
        ConfigManager  ModuleManager  EventBus
             │            │            │
             └────────────┼────────────┘
                          │
                     Capability
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
   HardwareManager   SensorRegistry   ActuatorRegistry
        │                 │                 │
        ├── SPI            ├── SHT31          ├── Relay
        ├── I2C            ├── DS18B20        ├── PWM
        ├── UART           ├── ADS1115        └── Valve
        ├── RS485          ├── Modbus
        └── CAN            └── Weather
```

---

# 21. Y agregaría una pieza que ahora considero fundamental

Con el Design System que acabamos de definir, incorporaría:

```text
ModuleRegistry
```

también al firmware.

No solamente al frontend/backend.

La arquitectura completa debería ser:

```text
                    Module System
                         │
          ┌──────────────┼──────────────┐
          │              │              │
       Frontend        Server        Firmware
          │              │              │
       Modules         Modules        Modules
          │              │              │
       Blocks           API          Drivers
```

Así, el mismo concepto de:

```text
Installed
Enabled
Disabled
Version
Dependencies
Capabilities
```

puede existir en todo el proyecto.

---

# 22. Orden de implementación que recomiendo

No implementaría todas las cosas pendientes simultáneamente.

### V8.0 — Núcleo configurable

```text
1. Configuration Engine
2. HardwareManager
3. BusManager
4. ModuleRegistry
5. CapabilityRegistry
6. SensorRegistry
7. ActuatorRegistry
8. StorageManager
```

### V8.1 — Hardware expandible

```text
9. SPI Manager
10. I2C Manager
11. 74HC165
12. MCP23017
13. MCP23S17
14. 74HC595 configurable
15. ADC Manager
```

### V8.2 — Networking

```text
16. W5500
17. NetworkManager
18. WiFi/Ethernet capability
19. MQTT abstraction
20. TLS abstraction
```

### V8.3 — Automatización

```text
21. RuleEngine
22. CalculatedVariableEngine
23. SafetyEngine
24. VPD
25. DewPoint
26. AlarmEngine
```

### V8.4 — Storage

```text
27. LittleFS
28. SD Manager
29. HistoryManager
30. Import/export
31. schema_version
32. migrations
```

### V8.5 — OTA

```text
33. Multi-target manifest
34. SHA-256
35. Compatibility
36. Health check
37. Rollback
```

---

# 23. V9

Después:

```text
Modbus
Industrial Sensors
WeatherManager
PCNT
Gateway
CAN/TWAI
Commissioning
Provisioning
Device Shadow completo
```

---

# 24. Servidor central

Después del núcleo V8:

```text
Historical retention
        ↓
Device Shadow actual
        ↓
Discovery / provisioning
        ↓
MFA
        ↓
Audit UI
        ↓
Backups
        ↓
Notifications
        ↓
Central OTA
```

---

# 25. Decisión fundamental que queda establecida

La arquitectura definitiva debería quedar así:

```text
                    ┌──────────────────────┐
                    │      SERVER          │
                    │ PostgreSQL           │
                    │ API                  │
                    │ MQTT                 │
                    │ Dashboard            │
                    │ Users/RBAC           │
                    │ History              │
                    └──────────┬───────────┘
                               │
                         Network/MQTT
                               │
                    ┌──────────▼───────────┐
                    │       ESP32          │
                    │                      │
                    │ Configuration        │
                    │ Hardware             │
                    │ Sensors              │
                    │ Actuators            │
                    │ Rules                │
                    │ Safety               │
                    │ Automation            │
                    │ Storage              │
                    │ Network              │
                    └──────────┬───────────┘
                               │
                  ┌────────────┼────────────┐
                  ▼            ▼            ▼
               Sensors      Actuators      Buses
```

Y la regla que **no debe cambiar**:

```text
SERVER
   ↓
administra / registra / visualiza / coordina

ESP32
   ↓
mide / decide / controla / protege
```

El archivo actual ya establece precisamente estos invariantes: el dispositivo funciona sin servidor, la automatización es local y el servidor administra mientras el ESP32 controla y protege. 

---

## Documento listo para usar

Yo reemplazaría la sección de dudas abiertas de `DUDAS-Y-DECISIONES.md` por esta versión consolidada:

# Dudas, decisiones y pendientes de implementación

> **Estado:** En desarrollo
> **Fecha:** 2026-09-29
> **Propósito:** consolidar las decisiones arquitectónicas que deben respetarse durante la implementación de V8, V9 y del servidor central.

---

# 1. Principios invariantes

Estas reglas no deben modificarse sin una decisión arquitectónica explícita:

1. El ESP32 funciona sin servidor.
2. El servidor nunca es necesario para una función automática crítica.
3. La automatización se ejecuta localmente.
4. Las comunicaciones son independientes de la lógica de control.
5. El servidor administra, registra, visualiza y coordina.
6. El ESP32 mide, decide, controla y protege.
7. Una pérdida de comunicación no debe detener una automatización crítica.
8. Las funcionalidades opcionales deben poder habilitarse/deshabilitarse.
9. Las páginas deben componerse mediante módulos y bloques.
10. El Core no debe depender de módulos opcionales.

---

# 2. Históricos

## Decisión

Utilizar PostgreSQL con particionado mensual.

### Retención

| Datos           |                                 Retención |
| --------------- | ----------------------------------------: |
| Crudos          |                                   30 días |
| Agregado 5 min  |                                     1 año |
| Agregado 1 h    |                                    5 años |
| Agregado diario | Configurable / preferentemente permanente |

### Campos adicionales

```text
source
sequence
status
quality
```

### Proceso

```text
Raw
 ↓
5 min
 ↓
1 h
 ↓
Daily
 ↓
retención
```

Nunca eliminar datos crudos antes de comprobar que fueron agregados correctamente.

---

# 3. Variables calculadas

## Decisión

Las variables calculadas importantes deben poder ejecutarse localmente.

Crear:

```text
CalculatedVariableEngine
```

Variables iniciales:

```text
VPD
DewPoint
AbsoluteHumidity
HeatIndex
ET0
```

Si una variable participa de una automatización crítica:

```text
ESP32 → cálculo local
```

El servidor también puede recalcularla para:

```text
históricos
gráficos
reportes
validación
analytics
```

---

# 4. Ubicación

La entidad `greenhouses` debe contener:

```text
latitude
longitude
elevation
timezone
```

La ubicación debe utilizarse para:

```text
sunrise
sunset
solar calculations
weather
ET0
```

`sunrise` y `sunset` no deben almacenarse como valores permanentes.

Deben calcularse según fecha y ubicación.

---

# 5. WeatherManager

Crear:

```text
WeatherManager
```

con adaptadores:

```text
OpenMeteoAdapter
RESTWeatherAdapter
MQTTWeatherAdapter
ModbusWeatherAdapter
```

Separar:

```text
FORECAST
OBSERVATION
```

Open-Meteo será el proveedor inicial para pronósticos.

Una estación física se tratará como una fuente de observaciones independiente.

---

# 6. MQTT Weather

Formato estándar:

```text
greenhouse/{greenhouse_id}/weather/{source}/state
greenhouse/{greenhouse_id}/weather/{source}/telemetry
greenhouse/{greenhouse_id}/weather/{source}/status
```

El payload debe contener timestamp, variables medidas y estado/calidad cuando corresponda.

---

# 7. WiFi AP

El SSID debe ser único:

```text
INVERNADERO-XXXXXX
```

El identificador se obtiene del dispositivo.

No utilizar la MAC como base de una contraseña determinista.

La contraseña del AP debe ser:

```text
aleatoria
única
persistente
```

Debe existir un mecanismo seguro de commissioning/recovery.

---

# 8. WiFi Scan

El escaneo WiFi ya se considera implementado.

No es prioridad de V8.

Debe permanecer dentro de:

```text
NetworkManager
```

y estar disponible para:

```text
WiFi configuration
Commissioning
Diagnostics
```

---

# 9. Web local

La web local debe requerir autenticación.

Inicialmente:

```text
ADMIN
```

Posteriormente:

```text
ADMIN
OPERATOR
VIEWER
```

La configuración avanzada de hardware debe requerir permisos elevados y, para operaciones críticas, confirmación adicional mediante PIN, botón físico u otro mecanismo equivalente.

---

# 10. TLS

La arquitectura debe soportar TLS desde V8.

### V8

Implementar:

```text
TLS abstraction
CA validation
HTTPS client
MQTT TLS
OTA HTTPS
```

### V9

Implementar:

```text
mTLS
device certificates
certificate rotation
```

No bloquear V8 esperando el sistema completo de PKI.

---

# 11. MQTT Provisioning

No aceptar automáticamente cualquier dispositivo que publique por primera vez.

Estados:

```text
DISCOVERED
PENDING
COMMISSIONED
ACTIVE
BLOCKED
REVOKED
```

Flujo:

```text
ESP32
 ↓
Discovery
 ↓
Server
 ↓
PENDING
 ↓
Commissioning
 ↓
ACTIVE
```

El auto-commissioning debe ser opcional y explícito.

---

# 12. Device Identity

Separar:

```text
device_id
device_uid
hardware_id
mac_address
```

El `device_id` debe ser estable.

La MAC es información de hardware, no la identidad lógica completa.

---

# 13. Device Shadow

El Shadow tendrá:

```text
desired
reported
actual
```

### Desired

Estado solicitado.

### Reported

Estado/configuración informado por el dispositivo.

### Actual

Estado físico efectivo.

Ejemplo:

```json
{
  "desired": {
    "pump": true
  },
  "reported": {
    "pump": true
  },
  "actual": {
    "pump": false
  }
}
```

Esto permite detectar discrepancias físicas.

---

# 14. Autenticación del servidor

Mantener:

```text
password_hash()
```

No almacenar contraseñas reversibles.

JWT continúa siendo el mecanismo inicial de autenticación de la API.

---

# 15. MFA

MFA/TOTP queda aprobado para una fase posterior del servidor.

Preparar:

```text
user_mfa
sessions
refresh_tokens
```

Las acciones críticas podrán requerir MFA/reautenticación.

---

# 16. PCNT

Crear:

```text
PulseCounterManager
```

Utilizarlo para:

```text
Flow
Rain
Wind
Pulse sensors
```

Arquitectura:

```text
PulseCounterManager
├── FlowMeter
├── RainGauge
└── Anemometer
```

Utilizar el driver PCNT moderno de ESP-IDF cuando corresponda al target.

---

# 17. Modbus

No existe autodiscovery universal.

Utilizar:

```text
Scan
 ↓
Profile detection
 ↓
Vendor/Product ID
 ↓
Commissioning
 ↓
SensorProfile
 ↓
SensorInstance
```

Arquitectura:

```text
SensorDriver
 ↓
SensorProfile
 ↓
SensorInstance
 ↓
Measurement
```

---

# 18. CAN/TWAI

Preparar:

```text
BusManager
```

para:

```text
I2C
SPI
UART
RS485
CAN/TWAI
```

CAN/TWAI no será requisito de V8.

---

# 19. 74HC595

El 74HC595 se considera:

```text
shift register
```

No debe documentarse como generador PWM hardware.

Para PWM utilizar:

```text
LEDC
MCPWM
PWM driver
```

según necesidad.

---

# 20. Configuration Engine

V8 debe implementar:

```text
ConfigurationManager
HardwareManager
BusManager
ModuleRegistry
CapabilityRegistry
SensorRegistry
ActuatorRegistry
```

---

# 21. Module System

El sistema debe ser modular.

Cada módulo debe declarar:

```text
id
version
dependencies
capabilities
permissions
configuration
```

Estados:

```text
NOT_INSTALLED
INSTALLED
ENABLED
DISABLED
ERROR
```

Debe ser posible:

```text
install
configure
enable
disable
update
uninstall
```

---

# 22. Page / Block System

Las páginas no deben ser monolíticas.

Deben componerse mediante:

```text
Page
 ↓
Slots
 ↓
Blocks
 ↓
Modules
```

Ejemplo:

```text
Dashboard
├── header
├── main
│   ├── Temperature
│   ├── Humidity
│   ├── Soil
│   ├── Irrigation
│   └── Alarm
└── sidebar
```

Los bloques deben poder instalarse posteriormente.

---

# 23. Capability System

El frontend, servidor y firmware deben utilizar capacidades.

Ejemplo:

```text
wifi
ethernet
sd
modbus
can
temperature
humidity
co2
```

La interfaz no debe mostrar funcionalidades que el dispositivo no soporta.

---

# 24. V8 — orden de implementación

```text
1. Configuration Engine
2. HardwareManager
3. BusManager
4. ModuleRegistry
5. CapabilityRegistry
6. SensorRegistry
7. ActuatorRegistry
8. StorageManager
9. SPI Manager
10. I2C Manager
11. 74HC165
12. MCP23017
13. MCP23S17
14. ADC Manager
15. W5500
16. TLS abstraction
17. RuleEngine
18. SafetyEngine
19. CalculatedVariableEngine
20. LittleFS
21. SD Manager
22. Import/export
23. schema_version
24. migrations
25. OTA multi-target
26. health check
27. rollback
```

---

# 25. V9 — industrial

```text
Modbus
Industrial Sensors
WeatherManager
PCNT
Gateway
CAN/TWAI
Commissioning
Provisioning
Device Shadow
```

---

# 26. Servidor central

Pendientes:

```text
Historical retention
Device Shadow actual
greenhouses.elevation
MFA/TOTP
Audit UI
Backups
Notifications
Central OTA
Discovery/provisioning
```

---

# 27. Regla de seguridad

Nunca convertir el servidor en dependencia de:

```text
irrigation
lighting
climate
safety
emergency
```

El servidor puede solicitar.

El ESP32 decide y ejecuta según sus reglas locales de seguridad.

---

# 28. Regla final

> **El sistema debe poder crecer agregando módulos, bloques, sensores, actuadores, buses y funcionalidades sin convertir el Core en un monolito.**

> **Una nueva funcionalidad debe poder instalarse, registrarse, configurarse, habilitarse, deshabilitarse y actualizarse con el menor impacto posible sobre el resto del sistema.**

### Mi recomendación para continuar ahora

Con estas decisiones cerradas, **no seguiría agregando funcionalidades al azar**. El siguiente paso debería ser implementar la base de **V8**:

**`Configuration Engine → HardwareManager → BusManager → ModuleRegistry → CapabilityRegistry → Sensor/Actuator Registry`**.

Ese conjunto es el cimiento de casi todo lo demás. Una vez terminado, W5500, 74HC165, MCP23017/MCP23S17, ADC adicionales, SD, Modbus, reglas y módulos de frontend se pueden agregar encima sin volver a modificar la arquitectura central.

[1]: https://www.postgresql.org/docs/18/ddl-partitioning.html?utm_source=chatgpt.com "PostgreSQL: Documentation: 18: 5.12. Table Partitioning"
[2]: https://open-meteo.com/en/docs?utm_source=chatgpt.com "🌦️ Docs | Open-Meteo.com"
[3]: https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/storage/nvs_encryption.html?utm_source=chatgpt.com "NVS Encryption - ESP32 - — ESP-IDF Programming Guide latest documentation"
[4]: https://docs.espressif.com/projects/esp-idf/en/latest/esp32p4/api-reference/protocols/esp_tls.html?utm_source=chatgpt.com "ESP-TLS - ESP32-P4 - — ESP-IDF Programming Guide latest documentation"
[5]: https://docs.espressif.com/projects/esp-idf/en/v6.0.3/esp32p4/api-reference/peripherals/pcnt.html?utm_source=chatgpt.com "Pulse Counter (PCNT) - ESP32-P4 - — ESP-IDF Programming Guide v6.0.3 documentation"
