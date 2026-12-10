# producto13_encuestas_nacionales_covid_2022 — Encuestas Nacionales COVID-19, Uso de Mascarillas, Actualidades y PYMES (Anonimizadas Ley 8968)

**Estado de la serie:** 2020–2022 · archived (0 PII verificado · Ley N.º 8968)
**Licencia de datos:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)  
**Licencia del código ETL:** [GNU GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)

## Descripción
Cuatro encuestas nacionales auditadas y anonimizadas (5,883 registros totales: Actualidades 2021, II Encuesta Nacional COVID-19 Oct 2022, Encuesta Uso de Mascarillas Jun 2022 y Encuesta Impacto PYMES MEIC Abr 2020), acompañadas de sus diccionarios completos y resúmenes interactivos con supresión k>=5 en celdas pequeñas de cruces.

## Citación Dual (Estilo Our World in Data)
- **Fuente primaria original:** CIOdD-UCR, Escuela de Estadística UCR (EEs-UCR) y MEIC.
- **Procesamiento analítico y estandarización:** Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica (UCR).

## Archivos generados
- `Actualidades_2021_anonimizada.csv`
- `II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.csv`
- `Encuesta_Uso_Mascarillas_Jun2022_anonimizada.csv`
- `Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.csv`
- `diccionario_Actualidades_2021.csv`
- `diccionario_II_Encuesta_Nacional_COVID19_Oct2022.csv`
- `diccionario_Encuesta_Uso_Mascarillas_Jun2022.csv`
- `diccionario_Encuesta_Impacto_COVID19_PYMES_MEIC.csv`
- `encuestas_resumen_interactivo.json`

## Notas metodológicas y resguardo de privacidad
Bases depuradas por `00_protocolo_anonimizacion_ley8968.R` sin teléfonos, correos, nombres ni direcciones. Las celdas de cruces bivariados con 1 <= n < 5 se suprimen en el visor.
