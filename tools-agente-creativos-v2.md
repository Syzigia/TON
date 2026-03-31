# 🛠️ Definición de Tools — Agente IA para Creativos v2.1

## Contexto

Este documento consolida las **68 tools** del sistema multi-agente para creativos. Incluye las 39 tools originales (validadas con 5 entrevistas de usuario) y **29 tools nuevas** derivadas de investigación de mercado ampliada: encuestas del sector, análisis de pain points publicados, y datos del Creator Economy Report 2024-2025.

Las tools nuevas se identifican con 🆕 y tienen origen en investigación de mercado en lugar de entrevistas directas.

**Distribución por agent:**
- 🤝 Client Agent: 7 tools (6 orig. + 1 nueva)
- 🎨 Creative Agent: 6 tools (5 orig. + 1 nueva)
- ⚙️ Production Agent: 10 tools (9 orig. + 1 nueva)
- 💰 Finance Agent: 11 tools (6 orig. + 5 nuevas)
- 📈 Growth Agent: 7 tools (0 orig. + 7 nuevas)
- 🎵 Audio/Video Agent: 5 tools (5 orig. + 0 nuevas)
- 📸 Photo Agent: 7 tools (2 orig. + 5 nuevas granulares)
- 📣 Publishing Agent: 8 tools (5 orig. + 3 nuevas)
- 💸 Monetization Agent: 6 tools (0 orig. + 6 nuevas)

---

# SECTOR 1 — DISEÑADORES GRÁFICOS FREELANCE

---

## 🤝 CLIENT AGENT — Gestión de Clientes

### 1. `client_intake_form` — Formulario Inteligente de Brief

**Origen:** Audio 1, Audio 4

**Qué hace:** Genera un formulario dinámico con preguntas clave para el primer acercamiento con el cliente. El cliente lo llena y el agente procesa las respuestas para generar un resumen accionable.

**Inputs:**
- Tipo de proyecto (identidad, branding, web, impresión, etc.)
- Preguntas personalizables por el diseñador
- Respuestas del cliente (texto libre, selección múltiple, uploads)

**Outputs:**
- Resumen ejecutivo del brief
- Lluvia de ideas / moodboard inicial
- Identificación de información faltante

**Pain point que resuelve:** *"Que la propia aplicación te dé ya un resumen realmente claro, que te ayude a vectorizar, a graficar, a aterrizarlo a algo gráfico."* — Audio 1

---

### 2. `feedback_summarizer` — Resumidor de Retroalimentación

**Origen:** Audio 2

**Qué hace:** Toma la retroalimentación larga y vaga del cliente (correo, mensaje, nota de llamada) y la destila en una lista concreta de cambios específicos.

**Inputs:**
- Texto de retroalimentación del cliente
- Contexto del proyecto actual

**Outputs:**
- Lista concreta de cambios: "Cambiar color de logo a rojo"
- Clasificación por prioridad o área (color, tipografía, layout, contenido)

**Pain point que resuelve:** *"Que tu plataforma diga 'cambia el color de logo a rojo' y ya. Para evitar tener que escucharlos… qué hueva."* — Audio 2

---

### 5. `email_manager` — Gestor Inteligente de Correos

**Origen:** Audio 3, Audio 4

**Qué hace:** Automatiza el flujo de correos con el cliente. Incluye auto-respuestas, resúmenes de correos largos, y secuencias automáticas según la etapa del proyecto.

**Inputs:**
- Correo recibido del cliente
- Etapa actual del proyecto
- Templates personalizables del diseñador

**Outputs:**
- Resumen de correo largo en puntos esenciales
- Borrador de respuesta automática según etapa
- Archivo automático por proyecto/cliente

**Flujo automatizado:**
1. Cliente contacta → Auto-respuesta + info general
2. Cliente acepta cotización → Formulario de brief + opciones de agendar
3. Post-reunión → Contrato con términos

**Pain point que resuelve:** *"Te mandan un correo de mil palabras y realmente siete palabras son lo esencial."* — Audio 3

---

### 8. `scheduling_tool` — Agendador de Reuniones

**Origen:** Audio 4

**Qué hace:** Muestra al cliente las fechas y horarios disponibles del diseñador para agendar una reunión.

**Inputs:**
- Disponibilidad del diseñador
- Preferencias de duración

**Outputs:**
- Widget de selección fecha/hora para el cliente
- Confirmación automática por correo
- Recordatorios previos a la reunión

**Pain point que resuelve:** *"Que en ese mismo formulario diga 'aquí te puedes agendar, elige unas fechas de entre tal día y un horario'."* — Audio 4

---

### 21. `audio_transcriber` — Transcriptor de Notas de Voz y Reuniones

**Origen:** Inferido de las propias transcripciones de entrevistas (todos los audios son notas de voz de WhatsApp)

**Qué hace:** Transcribe notas de voz, llamadas y reuniones, y extrae información accionable.

**Inputs:**
- Audio (nota de voz de WhatsApp, grabación de reunión, llamada)
- Contexto del proyecto (opcional)

**Outputs:**
- Transcripción literal
- Resumen ejecutivo
- Lista de action items / cambios solicitados

**Por qué importa:** En el mercado mexicano/latinoamericano, el audio de WhatsApp es el canal de comunicación #1 con clientes.

---

### 25. `client_education_explainer` — Educador de Clientes

**Origen:** Inferido de Audio 4 — *"luego no entienden bien lo de los cambios"* | Audio 3 — *"es bastante desgastante tener que explicarle al cliente"*

**Qué hace:** Genera explicaciones claras y amigables para educar al cliente sobre conceptos de diseño, justificar decisiones creativas o explicar por qué algo tiene el precio que tiene.

**Inputs:**
- Concepto a explicar (ej: "por qué el logo necesita estar en vectorial")
- Nivel de conocimiento del cliente (básico, intermedio)
- Tono deseado (formal, amigable, directo)

**Outputs:**
- Explicación en lenguaje no técnico
- Analogías y ejemplos relevantes
- Versión corta (para mensaje) y versión larga (para correo)

---

### 40. `satisfaction_monitor` — Monitor de Satisfacción Post-Entrega 🆕

**Origen:** Investigación de mercado — NPS para freelancers, retención de clientes

**Por qué importa:** El 80% de los ingresos del freelance viene de clientes recurrentes y referidos. Pero muy pocos tienen un sistema para medir satisfacción y detectar oportunidades de referido automáticamente.

**Qué hace:** Envía una micro-encuesta automática 48h después de la entrega final. Analiza las respuestas y clasifica el cliente según su estado: promotor (candidato a referido/reseña), neutro (relación funcional), o detractor (riesgo de churn).

**Inputs:**
- Confirmación de entrega final (trigger automático desde Finance Agent)
- Datos del proyecto y cliente

**Outputs:**
- Resumen de satisfacción por proyecto
- Clasificación NPS del cliente: promotor / neutro / detractor
- Trigger a Growth Agent si NPS ≥ 8 → solicitar testimonial
- Alerta si NPS < 6 → el diseñador debe hacer seguimiento manual

**Flujo típico:**
```
[Entrega final] → [48h] → email de micro-encuesta al cliente
→ Cliente responde → agente analiza
→ NPS ≥ 8: Growth Agent → testimonial_collector
→ NPS < 6: alerta al diseñador para llamada de recuperación
```

---

## 🎨 CREATIVE AGENT — Pipeline Creativo

### 3. `trend_research` — Investigación de Tendencias y Referencias

**Origen:** Audio 3

**Qué hace:** Dado un tipo de proyecto o industria, busca proyectos similares, tendencias actuales y referencias visuales para inspiración.

**Inputs:**
- Tipo de proyecto (identidad, packaging, web, etc.)
- Industria del cliente
- Estilo deseado (opcional)

**Outputs:**
- Referencias de proyectos similares
- Tendencias de diseño relevantes al nicho
- Paletas de color sugeridas, estilos tipográficos en tendencia

**Pain point que resuelve:** *"Llega un cliente y te dice que ocupa una identidad para una asociación de TDAH y no tienes ni idea de qué hacer ni si hay más asociaciones."* — Audio 3

---

### 12. `moodboard_generator` — Generador de Moodboards Visuales

**Origen:** Inferido de Audio 1 — *"una lluvia de ideas… que te ayude a aterrizarlo a algo gráfico"*

**Qué hace:** A partir del brief procesado, genera automáticamente un moodboard con imágenes de referencia, paletas de color, tipografías sugeridas y estilos visuales.

**Inputs:**
- Brief procesado del cliente
- Palabras clave de estilo
- Referencias visuales del cliente (opcional)

**Outputs:**
- Collage visual / moodboard descargable (PDF o imagen)
- Paleta de colores extraída de referencias
- Sugerencias tipográficas
- Notas de dirección creativa

---

### 13. `color_palette_manager` — Gestor de Paletas de Color

**Origen:** Inferido de Audio 2 — *"cambia el color de logo a rojo"* | Audio 5 — *"separación de colores"*

**Qué hace:** Gestiona paletas de color con conversión automática entre sistemas (RGB, CMYK, Pantone, HEX), extrae paletas de imágenes, sugiere combinaciones armónicas, y prepara separación de colores para impresión.

**Inputs:**
- Colores del proyecto (HEX, RGB, imagen de referencia)
- Uso final (digital, offset, serigrafía)
- Número de tintas permitidas

**Outputs:**
- Paleta completa con equivalencias en todos los sistemas
- Separación de colores para impresión
- Sugerencias de colores complementarios
- Alerta si un color no es reproducible en el sistema elegido

---

### 23. `font_identifier_suggester` — Identificador y Sugeridor de Tipografías

**Origen:** Inferido de Audio 5 — contexto de logos mal documentados y briefs vagos

**Qué hace:** Identifica tipografías de imágenes o muestras, y sugiere alternativas disponibles en Google Fonts o Adobe Fonts.

**Inputs:**
- Imagen con texto tipografía a identificar
- Contexto del proyecto (para sugerencias afines)

**Outputs:**
- Nombre de la tipografía identificada (con % de confianza)
- Alternativas gratuitas más cercanas
- Pares tipográficos sugeridos (heading + body)

---

### 26. `social_copy_generator` — Generador de Copies para Redes Sociales

**Origen:** Audio 4 — contexto de creadores de contenido que también diseñan su propio contenido

**Qué hace:** Genera texto para publicaciones en redes sociales a partir de imágenes, briefs o temas dados. No suena a IA.

**Inputs:**
- Imagen o descripción del diseño
- Red social destino (Instagram, LinkedIn, TikTok, X)
- Tono de voz (formal, cercano, aspiracional)

**Outputs:**
- Copy principal
- Variaciones de hook
- Hashtags sugeridos
- CTA recomendado

---

### 41. `ai_concept_generator` — Generador de Conceptos Visuales 🆕

**Origen:** Investigación — *"Designers strive to discover inspiration and to overcome creative blocks"* | Dolor de blank canvas

**Por qué importa:** El miedo al lienzo en blanco y el tiempo de conceptualización son pain points universales de diseñadores. Tener 3-5 bocetos de dirección rápidos para presentar en la primera reunión cambia la percepción de valor del diseñador ante el cliente.

**Qué hace:** A partir del brief aprobado y el moodboard de referencia, genera 3-5 concepts visuales rápidos (thumbnails de dirección creativa, no arte final) que el diseñador puede presentar al cliente como opciones de camino.

**Inputs:**
- Brief procesado (output de `client_intake_form`)
- Moodboard aprobado (output de `moodboard_generator`)
- Estilo de cada concept deseado (minimalista, ilustrativo, tipográfico, etc.)

**Outputs:**
- 3-5 thumbnails de dirección creativa
- Descripción de concepto de cada propuesta
- Notas para el diseñador: qué refinar en cada dirección
- Formato: imagen baja resolución para presentación inicial

**Importante:** No reemplaza al diseñador — propone bocetos de dirección que el diseñador refina. La herramienta es co-piloto, no piloto.

---

## ⚙️ PRODUCTION AGENT — Procesamiento de Assets Estáticos

### 9. `image_vectorizer` — Vectorizador de Imágenes

**Origen:** Audio 5

**Qué hace:** Convierte logos e imágenes en formato raster (JPG, PNG) a formato vectorial, con separación de colores incluida.

**Pain point que resuelve:** *"Mucha gente tiene su logo en JPG o PNG… estaría chingón que se pudiera vectorizar fácil."* — Audio 5

---

### 10. `print_spec_advisor` — Asesor de Especificaciones de Impresión

**Origen:** Audio 5

**Qué hace:** Recomienda el mejor sistema de impresión, el más económico, y las consideraciones técnicas según el proyecto.

**Inputs:**
- Tipo de producto (lona, tarjeta, folleto, espectacular)
- Dimensiones, número de tintas, cantidad de piezas, acabados

**Outputs:**
- Sistema de impresión recomendado (offset, digital, gran formato)
- Opción más económica vs. mejor calidad
- Especificaciones técnicas del archivo (resolución, sangrado, perfil de color)

**Pain point que resuelve:** *"Que te diga cuál es el mejor sistema de impresión, cuál es el que más te conviene."* — Audio 5

---

### 11. `image_enhancer` — Mejora de Calidad de Imagen

**Origen:** Audio 5

**Qué hace:** Mejora la calidad de imágenes que el cliente proporciona en baja resolución mediante upscaling con IA.

---

### 14. `file_format_converter` — Conversor Universal de Formatos

**Origen:** Inferido de Audio 5 — contexto general de vectorización y entrega

**Qué hace:** Convierte archivos entre cualquier combinación de formatos gráficos (JPG, PNG, SVG, PDF, AI, EPS, TIFF, PSD, WEBP) preservando la mayor calidad posible.

**Soporte:** Conversión en lote de múltiples archivos simultáneamente.

---

### 15. `batch_asset_resizer` — Redimensionador Masivo de Assets

**Origen:** Inferido de Audio 4 — necesidad de múltiples variantes de entregables

**Qué hace:** Genera automáticamente todas las variantes de tamaño de un asset según el uso final: logo en múltiples versiones, formatos para cada red social, firma de correo, favicon, etc.

**Por qué importa:** Un proyecto de identidad puede requerir 20-40 variantes del logo. Hacerlas manualmente toma horas. Automatizado: 2 minutos.

---

### 16. `preflight_checker` — Verificador de Pre-impresión

**Origen:** Inferido de Audio 5 — contexto técnico de impresión

**Qué hace:** Verifica que un archivo de diseño cumple todas las especificaciones técnicas antes de enviarlo a imprenta: resolución, sangrado, perfil de color, fuentes incrustadas, capas, transparencias.

**Outputs:**
- Reporte de errores críticos y advertencias
- Sugerencias de corrección automática donde sea posible

---

### 19. `brand_guideline_generator` — Generador de Manual de Marca

**Origen:** Inferido de Audio 5 — clientes con logos "tirados nomás así"

**Qué hace:** Compila automáticamente un manual de identidad de marca basado en los assets y decisiones del proyecto.

**Outputs:**
- Manual de marca en PDF profesional (logo, color, tipografía, aplicaciones)
- Versión resumida de 1 página ("cheat sheet") para el cliente

**Por qué importa:** Un manual de marca se cobra entre $3,000-$15,000 MXN adicionales. Automatizar su generación convierte 6-10 horas de trabajo en 15 minutos de revisión.

---

### 20. `watermark_proofing` — Sistema de Pruebas con Marca de Agua

**Origen:** Inferido de Audio 4 — proceso de anticipo del 50% antes de entrega

**Qué hace:** Genera versiones de prueba de los diseños con marca de agua o resolución limitada, para compartir con el cliente antes del pago final.

**Outputs:**
- Archivo con marca de agua
- Link compartible con expiración
- Registro de cuántas veces el cliente vio el proof

---

### 24. `background_remover` — Removedor de Fondos

**Origen:** Audio 5 — contexto de logos y fotos de producto

**Qué hace:** Remueve fondos de imágenes (logos, fotos de producto, fotos de personas) con IA de segmentación.

---

### 42. `mockup_generator` — Generador de Mockups Contextuales 🆕

**Origen:** Investigación — valor percibido en presentaciones de diseño; pain point de "el cliente no puede imaginar el logo aplicado"

**Por qué importa:** Los mockups son el principal factor de percepción de valor en propuestas de diseño. Un logo en un PDF plano vs. el mismo logo en la fachada de un local, en una tarjeta y en una taza — el cliente está dispuesto a pagar el doble por el segundo. La investigación muestra que las agencias de diseño cobran mockups como un servicio por separado.

**Qué hace:** Genera presentaciones visuales del diseño en contexto real usando plantillas de mockup personalizables.

**Inputs:**
- Logo o diseño a presentar
- Categoría de mockup (señalética, papelería, digital/web, packaging, textil, espacios)
- Paleta de colores del proyecto para colorizar el mockup

**Outputs:**
- Mockups en alta resolución listos para presentar al cliente
- Variaciones de color del contexto (fondo claro, oscuro, colores de marca)
- Archivo PDF de presentación con todos los mockups

**Casos de uso:**
- Identidad de marca → logo en fachada, tarjeta en mano, membrete, taza, tote bag
- App/web → teléfono, tablet, laptop en contexto
- Packaging → producto en estante, en mano, detalle de etiqueta

---

# COMPARTIDOS — AMBOS SECTORES

---

## 💰 FINANCE AGENT — Gestión Financiera del Freelance

### 4. `time_estimator` — Estimador de Tiempo de Proyecto

**Origen:** Audio 3

**Qué hace:** Basado en el alcance del proyecto, estima las horas mínimas y máximas y genera un timeline sugerido.

**Pain point que resuelve:** *"Que te diga 'sabes qué, este proyecto mínimo mínimo te va a llevar tantas horas si le echas ganas'."* — Audio 3

---

### 6. `pricing_calculator` — Calculadora de Precios y Cotizaciones

**Origen:** Comentario directo del usuario

**Qué hace:** Calcula un precio justo basado en horas estimadas, complejidad, mercado y experiencia del diseñador. Genera el documento de cotización listo para enviar.

**Outputs:**
- Cotización desglosada (por entregable o por fase)
- Explicación para el cliente del porqué del precio
- Comparación con paquetes disponibles

**Pain point que resuelve:** *"Es bastante desgastante tener que explicarle al cliente el costo de tu trabajo."* — Usuario

---

### 7. `contract_generator` — Generador de Contratos y Términos

**Origen:** Audio 4

**Qué hace:** Genera un contrato personalizado con todos los términos: anticipo, forma de pago, número de revisiones, costo de revisiones extra, tiempos de entrega.

**Pain point que resuelve:** *"Luego no entienden bien lo de los cambios… te hacen otra más, se las quieres cobrar y no entienden."* — Audio 4

---

### 17. `invoice_payment_tracker` — Rastreador de Facturas y Pagos

**Origen:** Inferido de Audio 4 — *"se paga primero el 50%"*

**Qué hace:** Genera facturas profesionales, rastrea el estatus de pago de cada proyecto, y envía recordatorios automáticos de pago pendiente.

**Outputs:**
- Factura en PDF con desglose de servicios
- Dashboard de estatus: pendiente / parcial / liquidado
- Recordatorios automáticos al cliente
- Reporte mensual de ingresos

---

### 18. `revision_tracker` — Contador y Controlador de Revisiones

**Origen:** Inferido de Audio 4 — conflicto constante con revisiones ilimitadas

**Qué hace:** Lleva el registro en tiempo real de revisiones usadas por proyecto, notifica cuando el cliente está por agotarlas, y automatiza el cobro de revisiones extra.

**Por qué importa:** Elimina el conflicto interpersonal más desgastante del diseño freelance. El sistema cobra, no tú.

---

### 22. `project_dashboard` — Panel de Control de Proyectos

**Origen:** Inferido de Audio 3 — *"administrar tu tiempo"* | Audio 4 — *"una sola [herramienta]"*

**Qué hace:** Vista centralizada de todos los proyectos activos con estatus, deadlines, pagos pendientes, revisiones usadas y próximos pasos.

---

### 43. `expense_tracker` — Rastreador de Gastos del Negocio 🆕

**Origen:** Investigación — los freelancers no separan gastos personales del negocio; pierden miles en deducciones no reclamadas

**Por qué importa:** La investigación muestra que los freelancers típicamente no saben cuánto gastan en herramientas, software, equipo y materiales — y por tanto no optimizan sus deducciones fiscales. Un freelance creativo promedio tiene $500-$2,000 MXN/mes en gastos deducibles no reclamados.

**Qué hace:** Registra y categoriza automáticamente los gastos del negocio: suscripciones a software (Adobe, Figma, etc.), equipo, materiales, coworking, viáticos, cursos.

**Inputs:**
- Recibo o factura (foto o PDF)
- Descripción del gasto
- Categoría (opcional, el agente la infiere si no se da)

**Outputs:**
- Gasto categorizado y almacenado
- Alerta si el gasto es deducible al 100% o parcialmente
- Reporte mensual de gastos por categoría
- Exportable en formato para contador / SAT

**Integración:** Con tarjeta o banco mediante Open Banking (México: SPEI, CoDi), o carga manual de estados de cuenta.

---

### 44. `tax_estimator` — Estimador de Impuestos Trimestrales 🆕

**Origen:** Investigación — *"Missing a quarterly payment can lead to the IRS coming knocking, slapping penalties"*; los freelancers creativos son de los que más frecuentemente tienen problemas fiscales por no apartar para impuestos

**Por qué importa:** Según investigación de mercado, la mayoría de freelancers creativos no hace pagos provisionales correctamente. Cuando llega la declaración anual, el impuesto acumulado los aplasta. Una tool que les diga "debes apartar X este mes" cambia su relación con el dinero.

**Qué hace:** Calcula el impuesto estimado del trimestre basándose en los ingresos del periodo (de `invoice_payment_tracker`) y los gastos deducibles (de `expense_tracker`).

**Inputs:**
- Ingresos del trimestre (tomados automáticamente de `invoice_payment_tracker`)
- Gastos deducibles del trimestre (de `expense_tracker`)
- Régimen fiscal del diseñador (RESICO, RIF, personas morales — configurable)
- País/estado (para tasas locales)

**Outputs:**
- Impuesto estimado a pagar del trimestre
- Monto recomendado a apartar mensualmente
- Recordatorio 2 semanas antes del vencimiento de pago
- Comparación con trimestre anterior
- Nota: "Esta es una estimación, no asesoría fiscal. Consulta a tu contador."

---

### 45. `cashflow_dashboard` — Dashboard de Flujo de Caja 🆕

**Origen:** Investigación — *"freelancers experience the fear of not earning enough on a daily basis"*; el ciclo hambre-y-abundancia tiene solución con visibilidad de flujo de caja

**Por qué importa:** El principal miedo del freelance no es conseguir clientes — es no saber cuándo va a llegar el siguiente ingreso. La visibilidad de flujo de caja a 90 días convierte la ansiedad en acción.

**Qué hace:** Proyecta el flujo de caja a 30, 60 y 90 días basándose en todos los datos financieros del sistema.

**Inputs:**
- Proyectos activos y su estatus de pago (de `invoice_payment_tracker`)
- Anticipos pendientes de cobrar
- Fechas estimadas de entrega (de `project_dashboard`)
- Gastos fijos recurrentes (de `expense_tracker`)
- Proyectos en pipeline (de Growth Agent → `lead_crm`)

**Outputs:**
- Proyección de ingresos a 30/60/90 días
- Alerta de "mes peligroso" (ingresos proyectados < gastos mínimos)
- Recomendación: "Necesitas cerrar al menos 1 proyecto nuevo antes del 15 del mes"
- Semáforo financiero: verde / amarillo / rojo por mes

---

### 46. `late_payment_chaser` — Perseguidor de Pagos Atrasados 🆕

**Origen:** Investigación — *"chasing payments is the task freelancers hate most"*; investigación de ManyPixels muestra que perseguir pagos es la tarea más odiada y la que más daña la relación cliente-diseñador

**Por qué importa:** El freelance promedio tiene 1-2 facturas vencidas en cualquier momento. Perseguirlas manualmente es incómodo y consume tiempo emocional desproporcionado. Automatizarlo elimina la incomodidad sin dañar la relación.

**Qué hace:** Cuando `invoice_payment_tracker` detecta una factura vencida, ejecuta automáticamente una cadena de seguimiento configurada por el diseñador.

**Secuencia por defecto (personalizable):**

| Día | Acción | Tono |
|-----|--------|------|
| Día 0 | Factura enviada al cliente | — |
| Día 1 vencida | Email suave de recordatorio | Amigable |
| Día 7 vencida | Email firme | Profesional |
| Día 14 vencida | Email con consecuencias claras | Directo |
| Día 21 vencida | Alerta al diseñador: escalar manualmente | — |

**Outputs:**
- Emails generados y enviados automáticamente
- Registro de cada contacto realizado
- Alerta al diseñador cuando una factura requiere intervención humana
- Dashboard de deuda total pendiente

---

### 47. `annual_income_summary` — Resumen Anual de Ingresos 🆕

**Origen:** Investigación — necesidad de reportes fiscales y análisis de negocio anual

**Qué hace:** Genera el reporte financiero anual consolidado del freelance: ingresos por cliente, por tipo de proyecto, gastos totales, utilidad neta e impuestos pagados.

**Inputs:**
- Datos del año fiscal completo (de `invoice_payment_tracker` + `expense_tracker`)
- Año a reportar

**Outputs:**
- Reporte anual en PDF con gráficas
- Desglose: ¿qué cliente generó más ingresos? ¿qué tipo de proyecto es más rentable?
- Exportable en formato para contador (CSV, XML)
- Comparativa con año anterior si aplica

---

## 📈 GROWTH AGENT — Crecimiento y Adquisición de Clientes

> Todas las tools de este agent son nuevas. Son el conjunto más estratégico del sistema — sin ellas, el agente es excelente para ejecutar proyectos pero ciego para atraer nuevos.

---

### 48. `portfolio_case_study_builder` — Constructor de Casos de Estudio 🆕

**Origen:** Investigación — *"Most portfolios only display work without guiding visitors toward action"*; lead generation requiere casos de estudio, no solo imágenes bonitas

**Por qué importa:** Un portfolio con solo imágenes consigue "likes". Un portfolio con casos de estudio consigue clientes. La investigación de mercado muestra que los casos de estudio son el principal factor de decisión de compra en servicios creativos — pero los diseñadores no los hacen porque "toman tiempo". Esta tool hace el 80% del trabajo.

**Qué hace:** Al cerrar un proyecto, transforma automáticamente los datos del proyecto en un case study narrativo listo para portfolio.

**Inputs:**
- Datos del proyecto (brief original, problema del cliente, proceso)
- Entregables finales (imágenes, mockups)
- Métricas de resultado (si el cliente las comparte: ventas, engagement, etc.)
- Testimonio del cliente (output de `testimonial_collector`)

**Outputs:**
- Texto narrativo del caso: problema → proceso → solución → resultado
- Versión larga para portfolio web (500-800 palabras)
- Versión corta para LinkedIn/Instagram (150-200 palabras)
- Sugerencia de imágenes a incluir (qué mockups mostrar y en qué orden)

---

### 49. `testimonial_collector` — Recolector de Testimonios 🆕

**Origen:** Investigación — *"True testimonials and reviews build credibility and trust"*; la mayoría de freelancers tiene testimonios positivos que nunca documentan

**Por qué importa:** Los testimonios son el principal factor de confianza en decisiones de contratación de freelancers. La mayoría de diseñadores los tiene — en conversaciones de WhatsApp que nadie verá nunca. Esta tool los formaliza y los hace visibles.

**Qué hace:** Cuando `satisfaction_monitor` detecta un cliente con NPS ≥ 8, dispara automáticamente una solicitud de testimonio personalizada.

**Inputs:**
- NPS del cliente (trigger desde `satisfaction_monitor`)
- Datos del proyecto completado
- Historial de la relación con el cliente

**Outputs:**
- Email personalizado de solicitud de testimonio (no genérico)
- Link a formulario simple de 3 preguntas abiertas
- Almacenamiento del testimonio en base de datos
- Formateado para diferentes usos: web, redes sociales, propuestas de venta
- Alerta al diseñador para compartirlo

---

### 50. `lead_crm` — CRM Ligero para Leads 🆕

**Origen:** Investigación — *"Most freelancers struggle with filling their pipeline with prospects who value their work and pay on time"*

**Por qué importa:** Un CRM de empresa es demasiado complejo para un freelance. No existe un CRM diseñado específicamente para el ciclo de ventas de un creativo: lead → primera llamada → propuesta → negociación → cerrado. Esta tool llena ese gap sin la complejidad de Salesforce o HubSpot.

**Qué hace:** Gestiona el pipeline de clientes potenciales con un sistema simple de etapas.

**Etapas del pipeline:**
```
LEAD → CONTACTADO → REUNIÓN AGENDADA → PROPUESTA ENVIADA → EN NEGOCIACIÓN → CERRADO ✅ / PERDIDO ❌
```

**Inputs:**
- Nombre del prospecto y empresa
- Fuente del lead (referido, redes, web, evento, cold outreach)
- Notas de cada interacción
- Valor estimado del proyecto

**Outputs:**
- Vista de pipeline con todos los leads en su etapa
- Alertas de seguimiento: "Han pasado 5 días sin respuesta de X"
- Tasa de conversión por fuente de lead
- Predicción de ingresos próximos 30 días (alimenta `cashflow_dashboard`)

---

### 51. `referral_tracker` — Rastreador de Referidos 🆕

**Origen:** Investigación — los referidos son la fuente de adquisición más efectiva y económica para freelancers creativos

**Por qué importa:** Entre el 30-50% de los nuevos clientes de un freelance exitoso vienen de referidos de clientes anteriores. Pero muy pocos tienen un sistema para: saber quién refirió a quién, agradecer formalmente al referidor, o incentivar más referidos.

**Qué hace:** Registra automáticamente cuando un nuevo lead viene referido por un cliente existente, agradece al referidor, y rastrea el ciclo de vida del referido.

**Inputs:**
- Nuevo lead en `lead_crm` con campo "referido por"
- Historial del cliente referidor

**Outputs:**
- Registro de la red de referidos
- Email de agradecimiento personalizado al referidor (generado, aprobado por diseñador antes de enviar)
- Si el referido se convierte en cliente: segundo mensaje de agradecimiento más especial
- Dashboard: ¿cuáles clientes refieren más? ¿cuáles nunca han referido pero podrían?
- Opcional: sistema de incentivo configurable (descuento en próximo proyecto)

---

### 52. `cold_outreach_generator` — Generador de Prospección Fría 🆕

**Origen:** Investigación — *"Freelancers proactively pitch brands"*; la prospección fría personalizada tiene 5-10x más tasa de respuesta que el spam genérico

**Por qué importa:** El 80% de los freelancers odia hacer cold outreach porque no saben cómo hacerlo bien — mandan mensajes genéricos que nadie responde. Esta tool genera mensajes altamente personalizados que parecen escritos a mano.

**Qué hace:** Dado un prospecto objetivo, investiga su negocio y genera un mensaje de primer contacto específico para esa empresa.

**Inputs:**
- URL o nombre del negocio objetivo
- Tipo de servicio que el diseñador quiere ofrecer
- Canal de contacto (email, LinkedIn, Instagram DM)
- Tono del mensaje (formal, cercano, directo)

**Proceso interno:**
1. Investiga el negocio (web search + RAG)
2. Identifica su dolor probable (identidad desactualizada, presencia débil en redes, etc.)
3. Redacta mensaje que conecta ese dolor con la solución del diseñador

**Outputs:**
- Mensaje personalizado listo para enviar (requiere aprobación del diseñador)
- Línea de asunto para email (3 opciones)
- Follow-up sugerido si no hay respuesta en 5 días
- Registra el outreach en `lead_crm`

---

### 53. `analytics_dashboard` — Dashboard de Analytics del Negocio 🆕

**Origen:** Investigación — *"80.9% of creators have invested in digital marketing analytics"*; decisiones basadas en datos vs. intuición

**Por qué importa:** La mayoría de freelancers no sabe qué tipo de proyecto es más rentable, qué canal trae mejores clientes, o cuántos proyectos activos puede manejar sin saturarse. Sin datos, es imposible crecer intencionalmente.

**Qué hace:** Cruza datos de todos los agents para generar insights de negocio accionables.

**Preguntas que responde:**
- ¿Qué tipo de proyecto tiene mayor tarifa por hora real (no estimada)?
- ¿Qué fuente de leads tiene mayor tasa de conversión?
- ¿Cuál es el ticket promedio por tipo de cliente?
- ¿Cuántas revisiones toman realmente los proyectos vs. las incluidas en contrato?
- ¿Qué cliente ha generado más ingresos en el tiempo (incluyendo referidos)?

**Outputs:**
- Dashboard visual con métricas clave
- Insights en lenguaje natural: "Tus proyectos de packaging tienen un 40% más de tarifa real/hora que tus identidades"
- Recomendaciones: "Considera priorizar packaging en tu próximo trimestre"
- Exportable mensual/trimestral

---

### 54. `client_reengagement_messenger` — Reactivador de Clientes Dormidos 🆕

**Origen:** Investigación — *"It's 5x cheaper to retain an existing client than acquire a new one"*; el freelance promedio tiene 10-20 clientes pasados sin contacto activo

**Por qué importa:** La mayoría de los mejores clientes de un freelance están en su lista de "ya les hice un proyecto hace 2 años" — clientes que estuvieron felices pero nadie les dijo cuándo volver. Esta tool convierte esa lista en ingresos recurrentes.

**Qué hace:** Identifica clientes que no han contratado en más de X meses (configurable) y genera mensajes de reactivación personalizados.

**Proceso:**
1. Detecta clientes sin actividad en X meses
2. Analiza qué hizo el diseñador para ese cliente
3. Identifica qué servicio complementario lógico podría necesitar ahora
4. Genera un mensaje específico (no "te escribo para ver si tienes trabajo")

**Ejemplo de mensaje generado:**
> "Hola [nombre], hace un año hicimos la identidad de [restaurante]. He notado que muchos de mis clientes del sector food están renovando su presencia en Instagram para el Q4. ¿Han pensado en crear templates para sus publicaciones? Te mando algunos ejemplos de lo que hemos hecho últimamente."

**Outputs:**
- Lista de clientes dormidos con fecha de último contacto
- Mensaje personalizado por cliente (requiere aprobación del diseñador)
- Registro en `lead_crm` si se reactiva la conversación

---

# SECTOR 2 — CREADORES DE CONTENIDO

---

## 🎵 AUDIO/VIDEO AGENT — Procesamiento de Audio y Video

### 28. `audio_cleaner` — Limpiador de Audio

**Origen:** Audio 3, Audio 4

**Qué hace:** Elimina ruido de fondo, ecos y interferencias de grabaciones de audio.

**Pain point que resuelve:** Mencionado explícitamente como dolor directo en grabaciones de podcast y videos.

---

### 33. `volume_normalizer` — Normalizador de Volumen

**Origen:** Audio 3, Audio 4

**Qué hace:** Normaliza el volumen de grabaciones de audio/video a niveles estándar de publicación (LUFS para YouTube, podcasts).

**Pain point que resuelve:** Mencionado directamente como causa de problemas post-publicación — audio demasiado bajo o con picos inesperados.

---

### 29. `silence_cutter` — Cortador de Silencios

**Origen:** Audio 4

**Qué hace:** Detecta y elimina automáticamente silencios, pausas largas y tiempos muertos de grabaciones de audio o video.

**Pain point que resuelve:** *"Cortando las partes de los videos"* — Audio 4. La tarea más tediosa de edición, mencionada 2 veces en entrevistas.

---

### 39. `smart_highlights_clipper` — Cortador Inteligente de Clips

**Origen:** Inferido de Audio 4 — *"cortando las partes de los videos"*

**Qué hace:** Analiza un video o podcast largo y detecta los momentos más interesantes, emocionales, o viralizables para extraerlos como clips cortos.

**Inputs:**
- Video o audio largo (podcast, entrevista, stream, webinar)
- Duración deseada de clips (15s, 30s, 60s, 90s)
- Criterio de selección (momentos de risa, frases impactantes, picos de energía)
- Número de clips a generar

**Outputs:**
- Clips extraídos listos para publicar
- Score de "potencial viral" por clip
- Transcripción de cada clip para usar como copy
- Formatos adaptados por plataforma (vertical para TikTok/Reels, horizontal para YouTube)

**Por qué importa:** Crear clips es la estrategia #1 de crecimiento para podcasters. Hacerlo manualmente toma 2-4 horas por episodio. Esto lo reduce a 15 minutos de revisión.

---

### 38. `subtitle_generator` — Generador de Subtítulos

**Origen:** Inferido de Audio 3 y 4 — contexto de podcasts y videos

**Qué hace:** Genera subtítulos sincronizados para videos y podcasts.

**Formatos:**
- SRT/VTT para plataformas que los soportan
- Video con subtítulos "quemados" (burned-in) para redes sociales
- Subtítulos en múltiples idiomas

**Estilos:** estándar, palabra por palabra (TikTok), karaoke

**Por qué importa:** Los videos con subtítulos tienen 40% más de retención. Subtitular manualmente un video de 10 minutos toma 1-2 horas. Automatizado: 2 minutos de revisión.

---

## 📸 PHOTO AGENT — Procesamiento y Corrección de Fotografía

> **Principio de diseño:** El creador define *qué* quiere corregir y *cuánto* con valores numéricos explícitos — el agente aplica esa instrucción a todo el lote. No hay IA adivinando el "look". La IA solo interviene en `bad_photo_filter` (descarte) y `preset_creator` (análisis de foto referencia).

### 30. `bad_photo_filter` — Filtro de Fotos Inservibles

**Origen:** Audio 3, Audio 4

**Qué hace:** Analiza automáticamente una sesión fotográfica y descarta las fotos inservibles (ojos cerrados, desenfocadas, sobreexpuestas, mal encuadradas), dejando solo las aprovechables para revisión humana.

**Política HITL:** El creador revisa el descarte propuesto antes de eliminar — nunca borra sin confirmación.

**Por qué importa:** Un creador de fotos de eventos puede tener 800 fotos de las cuales 600 son basura. Filtrarlas manualmente toma horas. Con IA: 5 minutos.

---

### 64. `batch_exposure_adjuster` — Ajustador de Exposición en Lote 🆕

**Origen:** Rediseño de `batch_photo_corrector` — la IA adivinando no es el modelo correcto

**Qué hace:** Aplica ajustes de exposición a todo el lote con valores numéricos precisos definidos por el creador.

**Parámetros configurables:**
- Brillo (-100 a +100)
- Contraste (-100 a +100)
- Gamma (0.1 a 3.0)
- Sombras (-100 a +100)
- Luces (-100 a +100)
- Negros y blancos

**Inputs:** Lote de fotos + valores de ajuste (absolutos o relativos: "aumenta exposición +0.5 stops respecto al valor actual de cada foto")

**Outputs:** Fotos procesadas en lote, preview de antes/después en 3 fotos representativas antes de confirmar

---

### 65. `batch_color_corrector` — Corrector de Color en Lote 🆕

**Origen:** Rediseño de `batch_photo_corrector`

**Qué hace:** Aplica correcciones de color en lote con parámetros explícitos definidos por el creador.

**Parámetros configurables:**
- Temperatura de color (en Kelvin exactos: 3200K, 5600K, etc., o slider)
- Tinte
- Saturación global (-100 a +100)
- Vibrance
- Saturación por canal HSL (Hue, Saturation, Luminance) por color individual

**Inputs:** Lote de fotos + valores de corrección

**Outputs:** Fotos procesadas en lote, preview antes/después en 3 fotos representativas

---

### 66. `batch_filter_applier` — Aplicador de Filtros/LUTs en Lote 🆕

**Origen:** Rediseño de `batch_photo_corrector`

**Qué hace:** Aplica un LUT (.cube, .3dl) o un preset guardado a todo el lote con la intensidad que defina el creador.

**Inputs:**
- Archivo LUT (.cube, .3dl) o selección de preset de la biblioteca del creador
- Intensidad del filtro (0-100%)
- Lote de fotos

**Outputs:**
- Fotos con filtro aplicado
- Opción de exportar con el filtro quemado o en capa separada (si el formato lo soporta)

**Integración:** Recibe presets creados con `preset_creator`. El flujo típico es: editar una foto a mano → `preset_creator` extrae la configuración → `batch_filter_applier` la aplica al resto.

---

### 67. `batch_sharpener_denoiser` — Nitidez y Reducción de Ruido en Lote 🆕

**Origen:** Rediseño de `batch_photo_corrector`

**Qué hace:** Aplica ajustes de nitidez y reducción de ruido en lote con control granular.

**Parámetros de nitidez:**
- Cantidad (0-150)
- Radio (0.5-3.0)
- Umbral (0-25)
- Máscara de enfoque

**Parámetros de reducción de ruido:**
- Luminancia (0-100)
- Color (0-100)
- Detalle (0-100)

**Cuándo usar:** Estandarizar una sesión completa shot en condiciones de poca luz; preparar imágenes para impresión en gran formato donde la nitidez es crítica.

---

### 68. `preset_creator` — Creador de Presets desde Foto Referencia 🆕

**Origen:** Flujo natural de trabajo de fotógrafos — editar una foto y aplicar el mismo look al resto

**Qué hace:** El creador selecciona una foto de la sesión que ya editó manualmente como referencia. El agente analiza todos sus ajustes actuales (exposición, color, saturación, curvas si aplica) y los extrae como preset listo para aplicar al lote.

**Inputs:**
- Foto referencia ya editada manualmente por el creador
- Nombre del preset para guardarlo en la biblioteca

**Proceso interno (IA):**
1. Analiza los metadatos de edición de la foto (valores de exposición, balance de blancos, saturación, etc.)
2. Los estructura como preset reutilizable
3. Genera una ficha del preset: nombre, descripción, tipo de luz para el que funciona mejor

**Outputs:**
- Preset guardado en la biblioteca del creador
- Ficha descriptiva: "Funciona mejor con luz natural de mediodía, tonos cálidos, sujetos en exteriores"
- Listo para usar en `batch_filter_applier`

---

### 34. `asset_organizer` — Organizador de Assets por Proyecto

**Origen:** Audio 3, Audio 4

**Qué hace:** Organiza automáticamente los archivos de trabajo en una estructura de carpetas coherente y nombra los archivos según convenciones configurables.

**Por qué importa:** *"A freelancer often has problems with missing design assets"* — investigación de mercado. La desorganización de archivos causa pérdidas de tiempo diarias.

---

## 📣 PUBLISHING AGENT — Distribución y Publicación

### 31. `task_prioritizer` — Priorizador de Tareas

**Origen:** Audio 3, Audio 4

**Qué hace:** Organiza la lista de tareas del creador por prioridad considerando: deadlines, energía requerida, dependencias entre tareas, y tiempo disponible del día.

---

### 32. `copy_proofreader` — Corrector de Copies y Textos

**Origen:** Audio 3, Audio 4

**Qué hace:** Revisa gramática, ortografía, tono y coherencia de copies, guiones, captions y textos escritos.

**También aplica a:** Sector 1 — revisión de manuales de marca, contratos (lenguaje, no contenido legal), propuestas.

---

### 35. `thumbnail_generator` — Generador de Miniaturas

**Origen:** Inferido de Audio 3 y 4 — contexto de videos de YouTube y podcasts

**Qué hace:** Genera thumbnails para videos y podcasts combinando fotografía, tipografía llamativa y elementos gráficos.

**Inputs:**
- Foto principal del creador o del tema
- Título del video
- Estilo visual del canal (colores, tipografía, elementos recurrentes)

**Outputs:**
- 3 variantes de thumbnail para A/B testing
- En el formato correcto para cada plataforma (YouTube: 1280x720px, etc.)

---

### 36. `content_calendar` — Calendario Editorial

**Origen:** Inferido de Audio 3 y 4 — necesidad de planificación de contenido

**Qué hace:** Planifica qué publicar, cuándo y en qué plataformas, considerando frecuencia ideal, eventos relevantes del nicho, y capacidad de producción del creador.

---

### 37. `platform_formatter` — Formateador por Plataforma

**Origen:** Inferido de Audio 3 y 4 — contexto de publicación en múltiples redes

**Qué hace:** Adapta un mismo contenido a las dimensiones y especificaciones de cada plataforma social (Instagram, TikTok, YouTube, LinkedIn, X, Pinterest).

---

### 55. `posting_scheduler` — Scheduler de Publicaciones 🆕

**Origen:** Investigación — *"56% of creators struggle with time management"*; el scheduling multiplataforma es uno de los mayores time-wasters del creador

**Por qué importa:** Publicar en 3-5 plataformas a mano, en el momento óptimo para cada una, consume 1-2 horas diarias que podrían ir a crear contenido. La investigación muestra que los mejores momentos de publicación varían por plataforma y nicho — optimizarlos manualmente es casi imposible.

**Qué hace:** Conecta con las APIs de Instagram, TikTok, YouTube, LinkedIn y X para programar publicaciones directamente desde el agente.

**Inputs:**
- Contenido listo para publicar (imagen/video + copy)
- Plataformas destino
- Fecha y hora deseada (o "optimizar automáticamente")

**Outputs:**
- Publicación programada en todas las plataformas seleccionadas
- Confirmación con preview de cómo se verá en cada plataforma
- Sincronización con `content_calendar`
- Notificación cuando se publica exitosamente

---

### 56. `seo_optimizer` — Optimizador SEO de Contenido 🆕

**Origen:** Investigación — YouTube SEO es la diferencia entre un video con 100 views y 100,000 views para el mismo contenido; *"80.9% of creators invested in digital marketing analytics"*

**Por qué importa:** La mayoría de creadores produce excelente contenido que nadie encuentra porque no optimizan títulos, descripciones y tags. El SEO en plataformas de contenido (YouTube, Spotify, iTunes) sigue reglas específicas que cambian constantemente.

**Qué hace:** Analiza y optimiza los metadatos de contenido (títulos, descripciones, tags, capítulos) para maximizar su descubribilidad en cada plataforma.

**Inputs:**
- Título actual del video/podcast
- Descripción actual
- Tags actuales (si los hay)
- Plataforma (YouTube, Spotify, Apple Podcasts)
- Transcripción del contenido (para detectar keywords naturales)

**Proceso interno:**
1. Analiza keywords del contenido
2. Investiga qué están buscando en ese nicho (RAG + web search)
3. Genera título optimizado, descripción con keywords, y tags
4. Si es YouTube: sugiere capítulos con timestamps para mejor retención

**Outputs:**
- Título optimizado (3 opciones) con score de click-through estimado
- Descripción completa con keywords naturales
- Tags optimizados
- Capítulos con timestamps (YouTube)
- Score de SEO antes y después

---

### 57. `newsletter_composer` — Compositor de Newsletters 🆕

**Origen:** Investigación — *"paid newsletters are growing"*; el email es el canal con mayor ROI para creadores pero la mayoría no tiene proceso para producirlos regularmente

**Por qué importa:** El email tiene 40x más conversión que redes sociales para venta de productos y brand deals. Pero crear una newsletter de calidad semanalmente es un proceso que la mayoría de creadores abandona por tiempo. Esta tool lo hace sistemático.

**Qué hace:** Genera newsletters completas a partir del contenido de la semana del creador.

**Inputs:**
- Links al contenido publicado esa semana (videos, posts, episodios)
- Tema principal que el creador quiere comunicar
- Tono de voz configurado del creador
- Sección de "noticias del nicho" (opcional — el agente investiga)
- CTA de la semana (¿qué quiere que hagan los suscriptores?)

**Outputs:**
- Newsletter completa lista para enviar (estructura: intro → contenido de la semana → tema de fondo → CTA)
- Versión optimizada para Beehiiv, Substack o Mailchimp
- Línea de asunto (3 opciones con score estimado de open rate)
- Texto de preview (el snippet que aparece en el email antes de abrirlo)

---

## 💸 MONETIZATION AGENT — Gestión de Ingresos del Creador

> Todas las tools de este agent son nuevas. Abordan el gap más crítico de v1: los brand deals representan el 68.8% de los ingresos de los creadores (Creator Economy Report 2024-2025).

---

### 58. `media_kit_generator` — Generador de Media Kit 🆕

**Origen:** Investigación — *"A well-crafted media kit shows professionalism and makes you more appealing to potential partners"*; el 77% de las agencias reporta dificultad para conseguir deals por falta de materiales profesionales de sus creadores

**Por qué importa:** Un media kit profesional es la diferencia entre ser ignorado y ser contratado por una marca. La mayoría de creadores no tiene uno, o tiene uno desactualizado. Esta tool lo genera automáticamente y lo mantiene al día.

**Qué hace:** Genera automáticamente el media kit del creador en PDF profesional.

**Inputs:**
- Datos del creador (nombre, nicho, tono de contenido)
- Métricas por plataforma (seguidores, engagement rate, alcance, demografía)
- Colaboraciones pasadas con marcas (si las hay)
- Tipos de contenido que produce
- Rangos de precio para cada tipo de colaboración (output de `rate_calculator`)

**Outputs:**
- Media kit en PDF con diseño profesional
- Secciones: quién soy, mis números, mi audiencia, tipos de colaboración, precios, casos de éxito
- Versión web (link shareable) y versión descargable
- Se actualiza automáticamente cada mes con las últimas métricas

---

### 59. `rate_calculator` — Calculadora de Tarifas para Creadores 🆕

**Origen:** Investigación — *"Negotiate fair compensation: understand your worth"*; los creadores frecuentemente se cotizan por debajo del mercado o pierden deals por cotizarse demasiado alto

**Por qué importa:** No existe un standard universal de tarifas para influencers y creadores. Las marcas saben esto y negocian agresivamente a la baja. Un creador con datos de mercado puede defender su precio; uno sin ellos acepta lo que le ofrecen.

**Qué hace:** Calcula la tarifa justa para cada tipo de colaboración basándose en las métricas del creador y benchmarks actuales del mercado.

**Variables consideradas:**
- Plataforma (Instagram, TikTok, YouTube, podcast)
- Tipo de contenido (post, story, reel, video largo, podcast mention)
- Métricas del creador (seguidores, engagement rate, alcance promedio)
- Nicho del creador (lifestyle, tech, finance, beauty, etc.)
- Derechos de uso solicitados por la marca (¿pueden usar el contenido en anuncios?)
- Exclusividad (¿no pueden mencionarse competidores?)
- Duración de la campaña

**Outputs:**
- Tarifa recomendada para el tipo de colaboración
- Rango (mínimo a negociar / precio objetivo / premium)
- Justificación de la tarifa para usar en negociación
- Comparativa con benchmarks del mercado en el mismo nicho

---

### 60. `brand_deal_tracker` — Tracker de Brand Deals 🆕

**Origen:** Investigación — *"The biggest challenge is sourcing and managing new deals"* (77% de agencias); los creadores independientes manejan sus deals en WhatsApp, email y notas dispersas

**Por qué importa:** Un creador con 5-10 brand deals activos en diferentes etapas no puede gestionarlos mentalmente. Sin sistema, se pierden deadlines, se olvidan entregables, y los pagos se retrasan. El brand_deal_tracker es el CRM específico para sponsorships.

**Qué hace:** Gestiona el pipeline completo de cada brand deal desde el primer contacto hasta el pago recibido.

**Etapas del pipeline:**
```
CONTACTO INICIAL → EN NEGOCIACIÓN → DEAL CERRADO →
BRIEF RECIBIDO → CONTENIDO EN PRODUCCIÓN → ENTREGADO →
EN REVISIÓN DE MARCA → APROBADO → PUBLICADO → FACTURADO → PAGADO ✅
```

**Inputs:**
- Nombre de la marca y contacto
- Tipo de deal (post, video, podcast mention, UGC, long-term partnership)
- Entregables acordados
- Fecha límite de entrega
- Monto acordado y condiciones de pago

**Outputs:**
- Vista de todos los deals activos por etapa
- Alertas de deadlines próximos (7 días, 3 días, 1 día)
- Recordatorio cuando la marca tarda en pagar
- Integración con `invoice_payment_tracker` para el cobro
- Histórico de todas las colaboraciones pasadas

---

### 61. `collaboration_pitch` — Generador de Propuestas a Marcas 🆕

**Origen:** Investigación — *"Identify brands that align with your content and craft personalized pitches"*; el 90% de los pitches de creadores son genéricos y se ignoran

**Por qué importa:** La investigación confirma que los pitches personalizados tienen 5-10x más tasa de respuesta que los genéricos. Pero personalizarlos correctamente toma tiempo de investigación que la mayoría de creadores no tiene.

**Qué hace:** Genera propuestas de colaboración personalizadas para marcas objetivo, investigando primero su contexto, campañas recientes y fit con la audiencia del creador.

**Inputs:**
- Nombre de la marca objetivo (URL de la empresa)
- Tipo de colaboración que el creador quiere proponer
- Plataforma(s) donde se ejecutaría
- Datos del creador (audiencia, métricas)

**Proceso interno:**
1. Investiga la marca (campañas recientes, valores, tono, competidores)
2. Analiza el fit: ¿por qué esta audiencia es valiosa para esta marca?
3. Redacta propuesta específica con datos concretos
4. Incluye las opciones de colaboración con precios (de `rate_calculator`)

**Outputs:**
- Email de pitch personalizado (requiere aprobación del creador antes de enviar)
- Documento de propuesta en PDF (si el pitch genera interés)
- Registra el outreach en `brand_deal_tracker`
- Seguimiento sugerido si no hay respuesta en 7 días

---

### 62. `affiliate_dashboard` — Dashboard de Afiliados 🆕

**Origen:** Investigación — *"Creators earned $1.1 billion from affiliate marketing in 2024"*; la mayoría de creadores tiene links de afiliado dispersos en múltiples plataformas sin visibilidad centralizada

**Por qué importa:** El marketing de afiliados es un ingreso pasivo significativo para creadores. Pero gestionarlo en múltiples plataformas (Amazon Associates, ShareASale, Impact, etc.) es caótico. Sin visibilidad centralizada, el creador no sabe qué productos convierten mejor ni cuánto ha generado en total.

**Qué hace:** Centraliza el tracking de todos los links de afiliado del creador en un solo lugar.

**Inputs:**
- Links de afiliado de diferentes plataformas (Amazon, ClickBank, Impact, ShareASale)
- Credenciales de las plataformas de afiliado (para importar datos automáticamente)

**Outputs:**
- Dashboard unificado: clics, conversiones, comisiones generadas por link
- Ranking de productos más rentables
- Comisiones pendientes de cobro por plataforma
- Alertas cuando una comisión está lista para retirar
- Recomendación: "Tus links de [categoría] convierten 3x mejor que los de [otra categoría]"

---

### 63. `ugc_contract_generator` — Generador de Contratos para UGC y Brand Deals 🆕

**Origen:** Investigación — *"UGC deals reflect a shift in brand strategies toward performance-driven creator collaborations"*; los creadores frecuentemente acuerdan deals sin contratos y luego hay disputas sobre derechos y pagos

**Por qué importa:** El UGC (User Generated Content) es una de las modalidades de colaboración de mayor crecimiento en 2024-2025 — las marcas quieren usar el contenido del creador en sus propios anuncios de pago. Sin un contrato claro, el creador no controla cómo se usa su imagen ni por cuánto tiempo.

**Qué hace:** Genera contratos para brand deals y UGC que protegen los intereses del creador.

**Secciones cubiertas:**
- Tipo de contenido y entregables específicos
- Derechos de uso: ¿puede la marca usar el contenido en anuncios? ¿por cuánto tiempo? ¿en qué plataformas?
- Exclusividad: ¿puede el creador mencionar competidores durante X período?
- Fecha límite de entrega y proceso de revisión (¿cuántas revisiones incluye el precio?)
- Condiciones de pago: monto, fecha, forma de pago
- Cláusula de cancelación: si la marca cancela después de producido el contenido
- FTC compliance: recordatorio de disclosure obligatorio

**Outputs:**
- Contrato en PDF listo para firmar digitalmente
- Versión simplificada ("term sheet") para negociación inicial
- Alerta si el deal propuesto por la marca contiene cláusulas desfavorables para el creador

---

## Resumen Global

| Categoría | Cantidad | Rango |
|-----------|----------|-------|
| Sector 1 — Client Agent | 7 | #1-#8, #40 |
| Sector 1 — Creative Agent | 6 | #3, #12, #13, #23, #26, #41 |
| Sector 1 — Production Agent | 10 | #9-#11, #14-#16, #19-#20, #24, #42 |
| Compartido — Finance Agent | 11 | #4, #6-#7, #17-#18, #22, #43-#47 |
| Compartido — Growth Agent | 7 | #48-#54 |
| Sector 2 — Audio/Video Agent | 5 | #28, #29, #33, #38, #39 |
| Sector 2 — Photo Agent | 7 | #30, #34, #64-#68 |
| Sector 2 — Publishing Agent | 8 | #31-#32, #35-#37, #55-#57 |
| Sector 2 — Monetization Agent | 6 | #58-#63 |
| **TOTAL** | **68** | — |
| Tools originales | 39 | — |
| Tools nuevas 🆕 | 29 | — |
| — de las cuales: corrección foto granular | 5 | #64-#68 |

---

## Hallazgos de Investigación de Mercado — Resumen

**Sobre Sector 1 (Diseñadores):**
- La fragmentación de herramientas es el dolor más citado: el creativo promedio usa 5-8 apps para hacer su trabajo (investigación Kittl 2024)
- Lead generation es el #1 pain point — la mayoría no tiene pipeline, solo reacciona
- Los freelancers pierden miles en deducciones fiscales no reclamadas por no trackear gastos
- El mockup y el case study son los factores de percepción de valor más impactantes en la venta

**Sobre Sector 2 (Creadores de Contenido):**
- El 56% de los creadores lucha con gestión del tiempo (encuesta Influence.co)
- Los brand deals representan el 68.8% de ingresos del creador (Creator Agency Report 2024-2025)
- El 58.3% de los creadores enfrentó dificultades de monetización recientemente
- El 80.9% de los creadores invirtió en analytics y skills de marketing digital el último año
- El video con subtítulos tiene 40% más retención — pero subtitular manualmente es un cuello de botella masivo

**Insight transversal:**
Los usuarios de ambos sectores comparten el mismo enemigo: el trabajo mecánico que consume tiempo creativo. La IA que "se nota" (ChatGPT-style) se rechaza. La IA que es invisible y hace el trabajo tedioso sin reemplazar el juicio creativo se acepta y adopta.

> *"Los usuarios YA usan IA pero la rechazan cuando se nota. No quieren que la IA haga el trabajo creativo; quieren que haga el trabajo mecánico de forma invisible."* — Hallazgo #13, v1
