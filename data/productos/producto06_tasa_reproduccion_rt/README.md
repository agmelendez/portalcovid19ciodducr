# producto06 — Tasa de Reproducción Efectiva (Rt) Nacional, Cantonal y Hospitalaria

**Estado de la serie:** Nacional diario: 809 días; Cantonal: 82 cantones; Hospitalario: 133 SE.
**Licencia de datos:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)  
**Licencia del código ETL:** [GNU GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)

## Descripción
Estimaciones bayesianas (EpiEstim / OPS-OMS) del número reproductivo efectivo Rt con intervalos de credibilidad al 95% a nivel nacional, cantonal y por ingresos hospitalarios (Salón y UCI).

## Citación Dual (Estilo Our World in Data)
- **Fuente primaria original:** Ministerio de Salud de Costa Rica, CCSS y estimaciones metodológicas CIOdD-UCR (paquete EpiEstim).
- **Procesamiento analítico y estandarización:** Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica (UCR).

## Archivos generados
- `rt_nacional_diario.csv`
- `rt_cantonal_diario.csv.gz`
- `rt_cantonal_ultimo_corte.csv`
- `rt_hospitalario_semanal.csv`

## Notas metodológicas y advertencias de sesgo
Un valor Rt > 1 indica expansión epidémica; Rt < 1 indica desaceleración. Valores en cantones con pocos casos diarios presentan mayor incertidumbre.
