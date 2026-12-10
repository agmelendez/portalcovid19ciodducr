# Política de Seguridad y Divulgación Responsable (`SECURITY.md`)

## Alcance
Esta política cubre el código fuente del pipeline ETL, los metadatos y el portal web estático del **MEGAREPOSITORIO COVID-19 Costa Rica** mantenido por el **Centro de Investigación Observatorio del Desarrollo (CIOdD)** de la **Universidad de Costa Rica (UCR)**.

## Garantías de Privacidad y Arquitectura
- El portal es un **sitio estático HTML/CSS/JS sin servidor de aplicaciones ni base de datos expuesta**.
- Ningún archivo de `99_CUARENTENA_AUDITORIA_PRIVACIDAD/` ni microdatos nominales forman parte del sitio público ni del repositorio Git.
- Antes de cualquier publicación se ejecuta el validador automatizado `02_pipeline_etl_datos/03_auditoria_seguridad_prepublicacion.py`.

## Cómo reportar una vulnerabilidad o incidente de privacidad (Ley N.º 8968)
Si identifica una vulnerabilidad de seguridad, dependencia comprometida o exposición inadvertida de datos personales, por favor notifíquelo de manera confidencial antes de divulgarlo públicamente:

- **Unidad responsable:** Centro de Investigación Observatorio del Desarrollo (CIOdD-UCR)
- **Sitio institucional:** https://odd.ucr.ac.cr/
- **Teléfono:** (506) 2511-2870
- **Alineamiento institucional:** Lineamiento CI-10-2025 (Accesibilidad) y directrices de seguridad del Centro de Informática (CI-UCR).
