# producto04 — Serie Semanal Epidemiológica y Continuidad Post-Apagón CCSS (2020–2024)

**Estado de la serie:** Serie semanal histórica: 235 semanas epidemiológicas (2020-03-01 a 2024-08-30).
**Licencia de datos:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)  
**Licencia del código ETL:** [GNU GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)

## Descripción
Serie agregada por Semana Epidemiológica que enlaza el periodo diario previo al ciberataque a la CCSS (junio 2022) con el seguimiento semanal posterior hasta 2024, más la serie hospitalaria pediátrica del Hospital Nacional de Niños (HNN).

## Citación Dual (Estilo Our World in Data)
- **Fuente primaria original:** Ministerio de Salud de Costa Rica y CCSS (Hospital Nacional de Niños y vigilancia semanal).
- **Procesamiento analítico y estandarización:** Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica (UCR).

## Archivos generados
- `semanal_covid19_cr.csv`
- `hospitalizacion_pediatrica_hnn.csv`

## Notas metodológicas y advertencias de sesgo
La columna `periodo_serie` marca explícitamente el quiebre metodológico posterior al ciberataque a la CCSS (`post_apagon_ccss_semanal`).
