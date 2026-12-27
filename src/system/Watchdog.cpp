#include "system/Watchdog.hpp"

namespace gh {

void Watchdog::begin(uint32_t timeoutSec) {
  esp_task_wdt_config_t config = {
    .timeout_ms = timeoutSec * 1000,
    .idle_core_mask = 0,
    .trigger_panic = true,
  };
  esp_task_wdt_init(&config); // inicializa TWDT con panic al expirar
  esp_task_wdt_add(NULL);     // vigilar la tarea actual (loop)
}

void Watchdog::subscribe() {
  // Añade la tarea que invoca este método al watchdog de tareas de ESP-IDF.
  // Cada tarea suscrita debe llamar feed() periódicamente (SEMA §132).
  esp_task_wdt_add(NULL);
}

void Watchdog::feed() {
  esp_task_wdt_reset();
}

} // namespace gh
