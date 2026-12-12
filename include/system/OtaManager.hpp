#pragma once
// Actualización OTA (sección 59) con ArduinoOTA (local) y descarga desde el
// servidor central (applyFromUrl) con rollback vía doble partición (app0/app1).
// La configuración (NVS) y los datos (SPIFFS) viven fuera de las particiones de
// app, por lo que se preservan entre actualizaciones.
//
// applyFromUrl usa el flujo (Stream) de red activo:
//   - HTTP  → GET manual sobre Client* (WiFi o Ethernet/W5500), alimenta Update.
//   - HTTPS → HTTPClient + WiFiClientSecure (solo WiFi; TLS sobre W5500 clásico
//             no está disponible sin una pila con TLS, p. ej. W5500lwIP).

#include <Arduino.h>
#include <Client.h>
#include <ArduinoOTA.h>

namespace gh {

struct PartitionInfo {
  struct Partition {
    String label;
    uint32_t address;
    uint32_t size;
    uint8_t type;
    uint8_t subtype;
    String state;  // new, pending_verify, valid, invalid, aborted, undefined
  };
  Partition running;
  Partition next;
  Partition otadata;
  String currentVersion;
};

class OtaManager {
public:
  void begin(const char* hostname);
  void loop() { ArduinoOTA.handle(); }

  // Descarga y aplica un firmware desde una URL (HTTP/HTTPS). Verifica SHA-256
  // cuando expectedSha tiene 64 hex chars. Retorna true si la descarga e
  // instalación terminaron correctamente (se reinicia inmediatamente).
  // netClient: cliente de red activo (WiFi o Ethernet) para el caso HTTP.
  bool applyFromUrl(const String& url, const String& expectedSha, Client* netClient = nullptr);

  // Verifica actualizaciones desde URL configurada o GitHub releases.
  // Retorna JSON con latest_version, update_available, firmware_url, release_notes.
  String checkForUpdate(const String& url = "");

  // Descarga e instala firmware desde URL con SHA-256 opcional.
  // Wrapper alrededor de applyFromUrl para consistencia.
  bool downloadAndApply(const String& url, const String& sha256, Client* client = nullptr);

  // Obtiene información de particiones OTA.
  PartitionInfo getPartitionInfo() const;

  // Verifica firma ECDSA P-256 (mbedtls) - future proof para firmas de firmware.
  bool verifySignature(const uint8_t* pubkey, const uint8_t* digest, const char* sigB64);

  bool updating() const { return updating_; }

private:
  bool updating_ = false;
};

} // namespace gh
