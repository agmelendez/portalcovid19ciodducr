# producto17 — Continuidad Epidemiológica COVID-19, Vigilancia Respiratoria y Variantes (Boletines MINSA 2023–2026)

- **Identificador:** `producto17_continuidad_boletines_minsa_2023_2026`
- **Responsable de curación y pipeline:** Agustín Gómez Meléndez (CIOdD-UCR)
- **Fuente primaria original:** Dirección de Vigilancia de la Salud (DVS) del Ministerio de Salud de Costa Rica, Caja Costarricense de Seguro Social (CCSS), Hospital Nacional de Niños (HNN) e INCIENSA (386 boletines epidemiológicos canónicos, hasta N.° 45 de 2026).
- **Licencia de datos abiertos:** Creative Commons Atribución 4.0 Internacional (`CC BY 4.0`).
- **Licencia de código ETL:** `GNU GPL-3.0-only`.

## Archivos incluidos

1. `semanal_covid19_cr_2020_2026_unificada.csv` — Serie semanal longitudinal completa (`2020-03-01` a `2026-12-05`, `353` SE calendario) con diferenciación explícita de los regímenes de vigilancia (`pre_apagon_ccss_semanal`, `post_apagon_ccss_semanal`, `vigilancia_rutinaria_boletin_minsa`, `vigilancia_rutinaria_minsa_v2026`).
2. `covid19_semanal_boletines_minsa_2023_2026.csv` — Extracción auditada con trazabilidad `archivo`, `sha256`, `pagina_pdf`, `evidencia_literal` y `qc_flag` (`171` semanas con corte, `163` con casos explícitos).
3. `covid19_auditoria_cruce_2023_2024.csv` — Auditoría de empalme semana a semana entre `producto04` y los boletines MINSA 2023–SE 35 2024 (`52/60` semanas con concordancia exacta de casos, `86.67%`) y registro de las `0` fechas saneadas en `producto04`.
4. `respiratorias_minsa_2022_2026.csv` — Series respiratorias acumuladas con control QC (`475` registros: IRAS, ETI, IRAG nacional VE-01 y Neumonía).
5. `hnn_respiratorio_boletines_2022_2026.csv` — Cortes operativos de ocupación respiratoria en el Hospital Nacional de Niños (`101` semanas).
6. `covid19_vacunacion_y_variantes_minsa_2024_2026.csv` — Coberturas de vacunación COVID-19 (1.ª–5.ª dosis en 2024) y cronología genómica INCIENSA/OMS hasta la variante bajo monitoreo **PJ.2.1** (SE 45–48 de 2026).

## Reglas metodológicas aplicadas (Protocolo MINSA CIOdD-UCR v1.3)

- **R1 / R11:** Semana epidemiológica (`se_corte`) y `anio_epi` extraídos del indicador específico, nunca del número de portada del boletín.
- **R5:** Ante cortes múltiples para la misma semana, prevalece la edición más reciente (incorporando rezago de notificación).
- **R8:** Ausencia de cifra textual o dato presente solo en gráfico sin etiqueta queda en blanco (`NA`), nunca imputado como `0`.
- **Cambio de métrica hospitalaria (2026 N.° 35+):** Entre 2023 y 2026 SE 35 se reporta `promedio_semanal` de hospitalizados; desde 2026 SE 36 se reporta `corte_puntual_ccss` (Salón y UCI). No deben mezclarse ni usarse para calcular tasas cruzadas de letalidad u hospitalización.
