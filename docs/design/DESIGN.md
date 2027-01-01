---
name: Listys Design System
generator: build-app-design-system
dsVersion: 1.4.0
generatedAt: 2026-12-21
source: https://claude.ai/artifact/KAkbbDaB5z8AjBz5g5zNZb
library: shadcn/ui (radix-luma) · Tailwind CSS 4
---

# Listys Design System

Derived from the DS at https://claude.ai/artifact/KAkbbDaB5z8AjBz5g5zNZb. Don't edit this file: change the DS and run the update command.

## Overview

Lo que cubre: fundamentos, componentes base y patrones de producto de la app Listys (mobile first, claro y oscuro, texto de producto en inglés).

- Neutros cálidos para trabajar; papel térmico donde aparece la marca.
- Azul para la acción principal y lo marcado; una acción primaria por vista.
- Color por entidad: lista azul, recibo cian, compra verde, tienda violeta; nunca como única señal.
- Cifras en IBM Plex Mono; títulos e interfaz en Instrument Sans (títulos hasta 700).
- Botones en píldora, tarjetas `rounded-4xl`, campos `rounded-3xl`.

Librería: shadcn/ui sobre Radix. Iconos: Hugeicons (`@hugeicons/core-free-icons` y `@hugeicons/react`), trazo 1.8 (1.5 en mosaicos, categorías y barra móvil; 2 en checks y cargas). No usar lucide-react en código nuevo.

**User decisions** (approved 2026-12-01; they replace the default rules inside their scope):

| ID | Rule | Default | Value | Scope | Why |
|---|---|---|---|---|---|
| UD-1 | No arbitrary values or new theme entries (Rules 2 and 4) | Tokens and theme steps only | Waived for display type, the printed receipt and picture geometry (see Marketing surfaces) | `/` and `src/components/marketing/` | A composed print piece needs sizes the product scale lacks |
| UD-2 | Focus uses the `ring` token | `ring`, 2.37:1 on paper | 2px `primary` outline, 2px offset; `inverse-action` on the night footer; -2px on the phone steps strip; none on the skip link's target | marketing pages | `ring` fails 3:1 on paper |
| UD-3 | Dark theme with `.dark` (Rule 5) | Both themes | Always light; the saved choice is kept for other routes | `/`, `/privacy`, `/terms` | Paper has no dark version |

**Open decisions** (pregunta antes de inventar):
1. **Borde de campos y outline:** `--input` sobre card da 1.45:1, por debajo de 3:1.
2. **Campos:** el canvas propone relleno card con filo; el código usa relleno `muted`.
3. **Barra de selección en oscuro:** `bg-slate-900` (#15171B) es igual al fondo oscuro; solo la sombra la separa.
4. **Casilla marcada en oscuro:** en las muestras, compiladas con `globals.css`, `dark:bg-transparent` gana al relleno primario y la casilla `lg` marcada queda sin fondo. Sin verificar en la app.
5. **Texto primario en oscuro:** `text-primary` (#193CB8) da 1.90:1 sobre card y 2.03:1 sobre background. Afecta a las iniciales del avatar `soft` y a «Shopping now» de la barra lateral.
6. **App alineada:** algunas propuestas pueden no estar implementadas (notas “por comprar” en la lista, copy nuevo en vacíos). Confirmar antes de tratarlas como definiciones.

## Rules

1. Componente: existente del DS → nativo de shadcn con sus variantes → composición de nativos. Headless propio o a medida requiere aprobación del usuario.
2. Valores: solo los tokens y clases de Foundations. Un valor fuera de escala se ajusta al paso más cercano. Sin valores arbitrarios nuevos. Los que ya existen en componentes del DS no son precedente. Exception: UD-1 on marketing surfaces.
3. Mismo rol, mismo componente y variante.
4. No crear tokens, clases, variantes ni entradas de tema sin un plan del DS que las confirme.
5. Tema oscuro con la clase `.dark`; cada token de color tiene su valor en `src/app/globals.css`.

## Foundations

### Color

`=` significa el mismo valor en oscuro. Usa la utilidad de Tailwind del token (`bg-primary`, `text-muted-foreground`, `border-border`).

#### Superficies, texto, acción y bordes

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| background | #F3F3F0 | #15171B | `--background` | Fondo de trabajo de la app. Utilidad: bg-background. |
| foreground | #15171B | #F5F5F2 | `--foreground` | Texto principal. text-foreground. |
| card | #FEFEFC | #1E1D1B | `--card` | Superficie de tarjetas, hojas y campos. bg-card. |
| card-foreground | #15171B | #F5F5F2 | `--card-foreground` | Texto sobre card. |
| popover | #FEFEFC | #1E1D1B | `--popover` | Fondo de menús y popovers. |
| popover-foreground | #15171B | #F5F5F2 | `--popover-foreground` | Texto en popovers. |
| primary | oklch(0.488 0.243 264.376) | oklch(0.424 0.199 265.638) | `--primary` | Azul Listys: acción principal y estado marcado. bg-primary. En la landing el azul solo significa “marcado” o acción. |
| primary-foreground | oklch(0.97 0.014 254.604) | = | `--primary-foreground` | Texto sobre primary (6.26:1 en claro, 8.11:1 en oscuro). |
| secondary | #F2F2EF | #2A2927 | `--secondary` | Superficie neutra secundaria y tiles. bg-secondary. In light, the secondary button uses the button-secondary tokens. |
| secondary-foreground | #15171B | #F5F5F2 | `--secondary-foreground` | Texto sobre secondary. |
| muted | #F3F3F0 | #2A2927 | `--muted` | Relleno atenuado (campos, pistas). |
| muted-foreground | #6A6A67 | #A3A29F | `--muted-foreground` | Texto secundario (4.88:1 sobre background, 5.37:1 sobre card). También el borde de checkbox sin marcar. |
| accent | #F2F2EF | #2A2927 | `--accent` | Hover de menús y navegación. |
| accent-foreground | #15171B | #F5F5F2 | `--accent-foreground` | Texto sobre accent. |
| destructive | oklch(0.577 0.245 27.325) | oklch(0.704 0.191 22.216) | `--destructive` | Acción destructiva. |
| destructive-foreground | oklch(1 0 0) | oklch(0.145 0 0) | `--destructive-foreground` | Texto sobre destructive sólido. |
| border | #E6E6E3 | rgba(245,245,242,0.1) | `--border` | Hairlines y separadores. border-border. |
| input | #D5D5D1 | rgba(245,245,242,0.15) | `--input` | Borde de control (outline). 1.45:1 sobre card: no cumple 3:1, ver Accessibility. |
| ring | oklch(0.708 0 0) | oklch(0.556 0 0) | `--ring` | Anillo de foco. |

#### Superficie inversa

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| inverse | #15171B | #26272B | `--inverse` | Toasts y barras oscuras (tinta neutra). |
| inverse-muted | #D5D5D1 | = | `--inverse-muted` | Texto secundario sobre inverse. |
| inverse-action | #93C5FD | = | `--inverse-action` | Acción sobre inverse (9.95:1). |

#### Feedback

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| feedback-success | #15803D | #86EFAC | `--feedback-success` | Éxito: texto, icono, punto. 4.79:1 sobre su subtle. |
| feedback-success-subtle | #F0FDF4 | #0D2A1B | `--feedback-success-subtle` | Variante subtle del rol success: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-success-tint | #DCFCE7 | #14532D | `--feedback-success-tint` | Variante tint del rol success: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-success-strong | #14532D | #BBF7D0 | `--feedback-success-strong` | Variante strong del rol success: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-warning | #B45309 | #FCD34D | `--feedback-warning` | Aviso: texto e icono. 4.5:1 justo sobre su tint. |
| feedback-warning-subtle | #FFFBEB | #2A1F0B | `--feedback-warning-subtle` | Variante subtle del rol warning: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-warning-tint | #FEF3C7 | #78350F | `--feedback-warning-tint` | Variante tint del rol warning: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-warning-strong | #78350F | #FDE68A | `--feedback-warning-strong` | Variante strong del rol warning: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-error | #B91C1C | #FCA5A5 | `--feedback-error` | Error: texto e icono. 6.4:1 sobre card. |
| feedback-error-subtle | #FEF2F2 | #2D1212 | `--feedback-error-subtle` | Variante subtle del rol error: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-error-tint | #FEE2E2 | #7F1D1D | `--feedback-error-tint` | Variante tint del rol error: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-error-strong | #7F1D1D | #FECACA | `--feedback-error-strong` | Variante strong del rol error: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-info | #1D4ED8 | #93C5FD | `--feedback-info` | Información y proceso en curso. |
| feedback-info-subtle | #EFF6FF | #0F1F3D | `--feedback-info-subtle` | Variante subtle del rol info: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-info-tint | #DBEAFE | #1E3A8A | `--feedback-info-tint` | Variante tint del rol info: subtle = fondo, tint = relleno, strong = texto sobre subtle. |
| feedback-info-strong | #1E3A8A | #BFDBFE | `--feedback-info-strong` | Variante strong del rol info: subtle = fondo, tint = relleno, strong = texto sobre subtle. |

#### Entidades

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| entity-list | #DBEAFE | #1E3A8A | `--entity-list` | Entidad Lista: relleno del tile y de la píldora activa. |
| entity-list-on | #1D4ED8 | #93C5FD | `--entity-list-on` | Entidad Lista: tinta sobre su relleno (5.49:1). |
| entity-receipt | #CFFAFE | #164E63 | `--entity-receipt` | Entidad Recibo: relleno. |
| entity-receipt-on | #0E7490 | #67E8F9 | `--entity-receipt-on` | Entidad Recibo: tinta (4.78:1). |
| entity-trip | #DCFCE7 | #14532D | `--entity-trip` | Entidad Trip: relleno. |
| entity-trip-on | #15803D | #86EFAC | `--entity-trip-on` | Entidad Trip: tinta (4.56:1). |
| entity-store | #EDE9FE | #4C1D95 | `--entity-store` | Entidad Tienda: relleno. |
| entity-store-on | #6D28D9 | #C4B5FD | `--entity-store-on` | Entidad Tienda: icono (5.98:1). |
| entity-store-text | #5B21B6 | #DDD6FE | `--entity-store-text` | Nombre de tienda como texto. |
| entity-store-chip | #F5F3FF | #2E1065 | `--entity-store-chip` | Chip de tienda. |

#### Colaboración

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| collab-primary | #7C3AED | #A78BFA | `--collab-primary` | Colaboración (listas compartidas). |
| collab-subtle | #F5F3FF | #2E1065 | `--collab-subtle` | Fondo de colaboración. |

#### Escaneo

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| scan-strong | #0369A1 | #7DD3FC | `--scan-strong` | Lectura de recibos: texto de escaneo. |
| scan-subtle | #E0F2FE | #0C2D48 | `--scan-subtle` | Lectura de recibos: fondo. |

#### Papel térmico (igual en ambos temas)

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| paper | #F5F5F2 | = | `--paper` | Papel térmico: fondo de landing, auth, invitación y momentos de recibo. bg-paper. |
| paper-sunken | #EBEAE6 | = | `--paper-sunken` | Papel hundido: bandas y barras fantasma. |
| paper-line | #D9D8D3 | = | `--paper-line` | Perforaciones y punteados. Decorativo, nunca borde de control. |
| paper-ink | #15171B | = | `--paper-ink` | Titulares y bordes de tinta sobre papel. |
| paper-text | #3B4048 | = | `--paper-text` | Texto corrido sobre papel. |
| paper-muted | #62666D | = | `--paper-muted` | Texto secundario sobre papel (5.28:1). |

#### Banda night (landing)

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| night | #14161A | = | `--night` | Banda y footer oscuros de la landing. |
| night-raised | #1E2127 | = | `--night-raised` | Superficie elevada sobre night. |
| night-line | #33373F | = | `--night-line` | Líneas sobre night. |
| night-text | #C9CDD4 | = | `--night-text` | Texto sobre night. |
| night-muted | #8C929C | = | `--night-muted` | Texto secundario sobre night. |

#### Gráficas

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| chart-1 | oklch(0.809 0.105 251.813) | = | `--chart-1` | Serie de gráficos (escala azul). |
| chart-2 | oklch(0.623 0.214 259.815) | = | `--chart-2` | Serie de gráficos (escala azul). |
| chart-3 | oklch(0.546 0.245 262.881) | = | `--chart-3` | Serie de gráficos (escala azul). |
| chart-4 | oklch(0.488 0.243 264.376) | = | `--chart-4` | Serie de gráficos (escala azul). |
| chart-5 | oklch(0.424 0.199 265.638) | = | `--chart-5` | Serie de gráficos (escala azul). |

#### Barra lateral

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| sidebar | #FAFAF9 | #1E1D1B | `--sidebar` | Sidebar de escritorio. |
| sidebar-foreground | #15171B | #F5F5F2 | `--sidebar-foreground` | Sidebar de escritorio. |
| sidebar-primary | oklch(0.546 0.245 262.881) | oklch(0.623 0.214 259.815) | `--sidebar-primary` | Sidebar de escritorio. |
| sidebar-primary-foreground | oklch(0.97 0.014 254.604) | = | `--sidebar-primary-foreground` | Sidebar de escritorio. |
| sidebar-accent | #F2F2EF | #2A2927 | `--sidebar-accent` | Sidebar de escritorio. |
| sidebar-accent-foreground | #15171B | #F5F5F2 | `--sidebar-accent-foreground` | Sidebar de escritorio. |
| sidebar-border | #E6E6E3 | rgba(245,245,242,0.1) | `--sidebar-border` | Sidebar de escritorio. |
| sidebar-ring | oklch(0.708 0 0) | oklch(0.556 0 0) | `--sidebar-ring` | Sidebar de escritorio. |

#### Neutros remapeados

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| slate-50 | #FAFAF9 | = | `--slate-50` | Primitivo cálido remapeado en @theme (utilidad slate-50). Los componentes nuevos usan el token semántico. |
| slate-100 | #F2F2EF | = | `--slate-100` | Primitivo cálido remapeado en @theme (utilidad slate-100). Los componentes nuevos usan el token semántico. |
| slate-200 | #E6E6E3 | = | `--slate-200` | Primitivo cálido remapeado en @theme (utilidad slate-200). Los componentes nuevos usan el token semántico. |
| slate-300 | #D5D5D1 | = | `--slate-300` | Primitivo cálido remapeado en @theme (utilidad slate-300). Los componentes nuevos usan el token semántico. |
| slate-400 | #A3A29F | = | `--slate-400` | Primitivo cálido remapeado en @theme (utilidad slate-400). Los componentes nuevos usan el token semántico. |
| slate-500 | #6A6A67 | = | `--slate-500` | Primitivo cálido remapeado en @theme (utilidad slate-500). Los componentes nuevos usan el token semántico. |
| slate-600 | #4D4D4B | = | `--slate-600` | Primitivo cálido remapeado en @theme (utilidad slate-600). Los componentes nuevos usan el token semántico. |
| slate-700 | #3A3C40 | = | `--slate-700` | Primitivo cálido remapeado en @theme (utilidad slate-700). Los componentes nuevos usan el token semántico. |
| slate-800 | #26282C | = | `--slate-800` | Primitivo cálido remapeado en @theme (utilidad slate-800). Los componentes nuevos usan el token semántico. |
| slate-900 | #15171B | = | `--slate-900` | Primitivo cálido remapeado en @theme (utilidad slate-900). Los componentes nuevos usan el token semántico. |
| slate-950 | #0E0F12 | = | `--slate-950` | Primitivo cálido remapeado en @theme (utilidad slate-950). Los componentes nuevos usan el token semántico. |

#### Otros

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| ink | oklch(0.1831 0.0309 263.3831) | = | `--ink` | Visor de recibo a pantalla completa. bg-ink. |
| white | #FEFEFC | = | `--white` | Primitivo cálido remapeado en @theme (utilidad white). Los componentes nuevos usan el token semántico. |

#### Secondary button

Extension confirmed by the user on 2026-12-01.

| Token | Light | Dark | Class / variable | Use |
|---|---|---|---|---|
| button-secondary | #DCE6FC | {secondary} | `bg-button-secondary` / `--button-secondary` | Fill of the secondary button. |
| button-secondary-hover | #CFDDFA | {secondary} | `hover:bg-button-secondary-hover` / `--button-secondary-hover` | Hover fill (light). |
| button-secondary-foreground | #1E40AF | {secondary-foreground} | `text-button-secondary-foreground` / `--button-secondary-foreground` | Text (6.96:1; 6.38:1 on hover). |

### Typography

Familias: `font-sans` = "Instrument Sans", system-ui, sans-serif · `font-display` = "Instrument Sans", system-ui, sans-serif · `font-brand` = "Instrument Sans", system-ui, sans-serif · `font-mono` = "IBM Plex Mono", ui-monospace, monospace

| Style | Size / line · weight | Family | Use |
|---|---|---|---|
| page-title | 24px / 32px · 700 | display | H1 de pantalla: font-display text-2xl leading-8 font-bold tracking-tight. |
| sheet-title | 20px / 28px · 600 | display | Título de hoja o diálogo, máx. 2 líneas. |
| card-title | 16px / 24px · 600 | display | Título de object card, una línea con elipsis. |
| body | 16px / 24px · 400 | sans | Descripción de pantalla y campos en móvil (text-base). |
| body-sm | 14px / 20px · 400 | sans | Texto de UI, data line, botones (500). |
| item-name | 14px / 20px · 600 | sans | Nombre de ítem en filas. |
| caption | 12px / 16px · 500 | sans | Metadatos, badges, tab bar. |
| figure | 14px / 20px · 500 | mono | Precios y cantidades, siempre tabular-nums. |
| figure-total | 18px / 24px · 500 | mono | Total de una card. |
| stub-label | 11px / 16px · 500 | mono | Etiqueta impresa del ticket: mayúsculas, tracking 0.1em. |

### Spacing

Base de 4px (utilidades de Tailwind).

| Token | Value | Use |
|---|---|---|
| space-1 | 4px | Separación mínima (gap-1). |
| space-1-5 | 6px | Icono + etiqueta (gap-1.5). |
| space-2 | 8px | Entre bloques de una card (gap-2). |
| space-3 | 12px | Padding de card tight, barra de selección. |
| space-3-5 | 14px | Padding de ticket y card de recibo (p-3.5). |
| space-4 | 16px | Padding de página móvil y de object card (p-4). |
| space-6 | 24px | Ritmo entre secciones (space-y-6) y card en md. |
| space-8 | 32px | Padding de página en lg. |
| space-11 | 44px | Altura táctil (h-11, size xl del botón). |

### Radius

| Token | Value | Use |
|---|---|---|
| radius-sm | 6px | Checkbox default. |
| radius-md | 8px | Checkbox grande, acción del toast. |
| radius-lg | 10px | Base (--radius). |
| radius-xl | 14px | Píldora de la tab bar; parte superior del ticket. |
| radius-2xl | 18px | Alert, toast, textarea. |
| radius-3xl | 22px | Inputs y diálogos. |
| radius-4xl | 26px | Botones (píldora) y cards. |

### Elevation

| Token | Value | Use |
|---|---|---|
| shadow-card | 0 1px 3px 0 rgba(21,23,27,0.1), 0 1px 2px -1px rgba(21,23,27,0.1) | Card en reposo (shadow-sm). |
| shadow-selection-bar | 0 16px 32px -12px rgba(21,23,27,0.5) | Barra de selección flotante. |
| shadow-tab-bar | 0 -1px 0 rgba(21,23,27,0.06), 0 -12px 24px -22px rgba(21,23,27,0.4) | Tab bar móvil. |
| shadow-ticket | 0 20px 25px rgba(21,23,27,0.1) | Ticket de papel (drop-shadow-xl). |

Clases habituales: card `shadow-sm`, menús `shadow-lg`, hojas `shadow-xl`.

## Core Components

### Button — `src/components/ui/button.tsx` · `Button` · library + extended · approved
Acción principal y secundaria de toda la app; un solo primario por zona. Código: `Button` de shadcn (`radix-luma`), siempre píldora (`rounded-4xl`).
- `default`: la acción principal de la zona. `secondary`: apoyo (tinte azul sin borde en claro). `outline`: Cancel y acciones sobre el fondo. `ghost`: acciones de baja jerarquía e iconos.
- `destructive` / `destructiveGhost`: borrar o descartar. `link`: acción textual. `cta`: landing y auth. `inverse`: sobre superficie de color.
- `field`: control que abre un selector (fecha). `segment`: una opción de un conmutador.
- `paper-*`: pantallas de auth y landing. `on-dark`, `on-dark-ghost`, `viewer`, `overlay`, `photo-stamp`, `segment-on-dark`, `shutter`: visor de fotos y escáner. `dropzone`, `dropzone-quiet`: zonas para añadir fotos.
- Variants: `default` `outline` `field` `secondary` `segment` `ghost` `destructive` `destructiveGhost` `inverse` `link` `paper-outline` `paper-segment` `paper-link` `photo-stamp` `cta` `on-dark` `on-dark-ghost` `viewer` `overlay` `segment-on-dark` `shutter` `dropzone` `dropzone-quiet`
- The landing header uses `touch` for its 44px action on phones and `xl` from `md`.
- Sizes: `quiet-touch` `xs` `sm` `alert-action` `default` `lg` `xl` `touch` `toolbar` `option` `row` `link-action` `mobile-action` `2xl` `block` `dropzone` `tile` `hero` `segment-sm` `shutter` `camera-action` `icon` `icon-xs` `icon-sm` `icon-lg` `icon-xl` `icon-2xl` `avatar` (`default` 36 · `lg` 40 · `xl` 44)

### Badge — `src/components/ui/badge.tsx` · `Badge`, `BadgeDot` · library + extended · approved
Etiqueta corta de estado, categoría o tienda; siempre texto, con punto o icono cuando indica estado.
- Estados de recibo y compra: `shopping`, `processing`, `completed`, `pending`, `failed` (fondo card, texto atenuado y punto de color).
- Etiquetas: `default`, `category`, `merged`, `neutral`, `secondary`, `outline`, `warning`, `destructive`.
- Tienda: `store` y `store-manual` (borde violeta cuando la fijó la persona).
- Tamaños: `default` 20 px, `lg` 28 px.
- Variants: `default` `secondary` `destructive` `outline` `ghost` `link` `processing` `completed` `shopping` `on-dark` `failed` `pending` `merged` `category` `neutral` `warning` `store` `store-manual`
- Sizes: `default` 20 · `lg` 28

### Card — `src/components/ui/card.tsx` · library + extended · approved
Superficie base: `rounded-4xl border bg-card shadow-sm`.
- Tamaños que cambian el relleno: `default` (24 px), `object` (16 px: tarjetas de lista, tienda, recibo y compra), `compact`, `tight`, `flush`, `receipt`, `trip`, `list`, `stat`, `saved`, `spending`, `notice`, `dashboard`, `dashboard-compact`.
- `tone`: `info`, `success`, `danger`, `muted`. `variant`: `stat`, `premium`, `accent`, `ghost`. `interactive` eleva la sombra al pasar el puntero.
- Partes: `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter` (`summary`, `status`).
- No se anidan tarjetas. `CardTitle` es un `div`: pon el encabezado semántico dentro.

### Field — `ui/input.tsx`, `ui/textarea.tsx`, `ui/label.tsx`, `ui/field.tsx`, `ui/input-group.tsx`, `ui/combobox.tsx`, `commons/form-field/form-field.tsx` · library + extended · approved
Etiqueta visible, control, ayuda y error. Campos: `rounded-3xl border-border bg-muted`, 44 px en teléfono y 36 px desde `md`, texto de 16 px.
- `Input`: variantes `default`, `amount`, `on-paper`; tamaños `default`, `lg`.
- `Textarea`: `default` y `compact`; superficies `card` y `paper`.
- Dentro de las hojas la superficie del campo sigue a la de la hoja y conserva el borde.
- El error va debajo del campo y no borra lo escrito.

### SelectionControls — `ui/checkbox.tsx`, `ui/radio-group.tsx`, `ui/switch.tsx` · library + extended · approved
Casilla, radio e interruptor. Casilla `lg` (22 px) en filas de ítems; el interruptor aplica el cambio al momento.
- Radio: `default`, `card`, `choice`, `ring` (círculo hueco que se llena con borde de 6 px).
- Cada control necesita etiqueta y un área táctil de 44 px que la incluya.

### Feedback — `ui/alert.tsx`, `app/sonner-toaster.tsx`, `commons/warning-alert.tsx` · library + extended · approved
Alertas en la página y avisos efímeros (toast).
- `Alert`: `default`, `info`, `warning`, `success`, `destructive`; `rounded-2xl`, icono en un `RowIcon` de tamaño `alert`. `WarningAlert` fija el icono de advertencia.
- **Ajuste del usuario (2026-12-01):** `destructive` lleva fondo `bg-feedback-error-subtle`, como los demás tonos, y borde `border-feedback-error/20`. Implemented in code (checked 2026-12-01).
- **Ajuste del usuario (2026-12-01):** `success` lleva borde `border-feedback-success/20`, como `info`, `warning` y `destructive`. Implemented in code (checked 2026-12-01).
- Cada tono combina icono y texto: el color nunca es la única señal.
- **Toast: Sonner** (`toast` de `sonner`), montado una sola vez con `SonnerToaster`. Abajo al centro, por encima de la barra móvil. `min-h-12 rounded-2xl bg-inverse`, texto blanco, descripción `text-inverse-muted`, acción `text-inverse-action`. Tipos: normal, `success` (check de Hugeicons en verde), `error`, `warning` e `info` (iconos de Sonner), cada uno con un aro de su color al 30 %. `ui/toast.tsx` y `ui/toaster.tsx` no están montados: no usarlos.

### ProgressAvatar — `ui/progress.tsx`, `ui/avatar.tsx` · library + extended · approved
Barra de progreso y avatares de colaboradores. La barra se vuelve verde al completarse y siempre va junto a la cifra.
- `Progress`: tamaños `default` 12 px, `md` 8, `sm` 4; tonos `default`, `soft`, `track`, `on-dark`; forma `square`.
- `Avatar`: `sm` 24 a `2xl` 96; respaldo con iniciales (`soft`, `initials`); `AvatarGroup` y `AvatarGroupCount`.

### RowIcon — `src/components/commons/row-icon.tsx` · `RowIcon` · custom · approved
Mosaico decorativo de icono; el color indica el objeto (lista azul, recibo cian, compra verde, tienda violeta) o el aviso.

### StatTile — `commons/stat-tile/stat-tile.tsx` · custom · approved
Cifra con icono y etiqueta. `white` (cifra de 24 px) en hojas de datos; `muted` (20 px) sobre una tarjeta. La cifra va en monoespaciada con números tabulares y la unidad en pequeño.

### Sheet — `commons/sheet-dialog/sheet-dialog.tsx`, `commons/sheet-dialog/confirm-sheet.tsx`, `ui/alert-dialog.tsx`, `ui/dialog.tsx` · library + extended · approved
Superficie de formularios y confirmaciones: hoja inferior en teléfono y diálogo centrado desde `sm`. Se construye sobre `AlertDialog`.
- `SheetDialog`: asa, título `sheet` (20/28, dos líneas como máximo), descripción de una o dos frases, chips y hasta tres datos, cierre de 44 px y cuerpo con desplazamiento. En escritorio mide hasta 520 px.
- `ConfirmSheet`: título, explicación, panel de consecuencia (`danger` o `warning`), y pie con Cancel (`outline`) y confirmar (`destructive` o `default`). En carga conserva el ancho y muestra el indicador.
- Mientras guarda o sube, no se puede cerrar.

### Dialog — `ui/dialog.tsx`, `ui/alert-dialog.tsx` · library + extended · approved
Diálogo centrado y visor a pantalla completa. Para formularios y confirmaciones usa `Sheet`.
- Contenido: `default`, `sheet`, `viewer` (`bg-ink`). `sheetOnPhones` lo convierte en hoja inferior.
- Título: `default`, `sheet`, `strong`, `viewer`, `viewer-compact`. Pie: `default`, `inline`, `sheet`, `sheet-stack`.
- Foco atrapado, Escape cierra y el foco vuelve al disparador (comportamiento de Radix, no verificado aquí).

### MenuPopover — `ui/dropdown-menu.tsx`, `ui/popover.tsx`, `ui/tooltip.tsx`, `commons/row-menu/row-menu.tsx` · library + extended · approved
Menú de fila, popover y tooltip. El menú `⋯` (`RowMenu`) reúne editar y borrar en un solo objetivo de 44 px.
- Opciones de 44 px con icono de 18 px; las destructivas en rojo, separadas por una línea.
- El tooltip nunca es el único lugar de una información necesaria.

### Calendar — `ui/calendar.tsx`, usado en `features/tickets/receipt/purchase-date-field.tsx` · library · approved
Selector de fecha dentro de un popover, abierto por un `Button variant="field"` (fecha de compra). Seleccionado en primario, hoy sobre `muted`, días no disponibles al 50 %.

### Skeleton — `ui/skeleton.tsx` · library · approved
Marcador de carga con la forma del contenido final: `bg-muted rounded-xl animate-pulse`, sin animación con movimiento reducido.

### NavigationAids — `ui/breadcrumb.tsx`, `ui/collapsible.tsx`, `ui/item.tsx`, `ui/separator.tsx`, `ui/scroll-area.tsx` · library + extended · approved
Piezas de apoyo: migas, plegable, `Item` y separador.
- `Collapsible` variantes `section` y `row`; el encabezado es un botón que expone si está abierto.
- `Item`: `default`, `outline`, `muted`; tamaños `default`, `sm`, `xs`.

### Roles

| Role | Component | Variant |
|---|---|---|
| Acción principal | Button | `default`; `lg` o `xl` en pies y barras |
| Acción de apoyo | Button | `secondary` |
| Cancelar | Button | `outline` |
| Confirmar un borrado | Button dentro de ConfirmSheet | `destructive` |
| Volver | Button | `ghost` |
| Estado de compra o recibo | Badge con punto | `shopping` `processing` `completed` `pending` `failed` |
| Tienda en una fila o tarjeta | EntityLabel | `row` o `default` |
| Tarjeta de lista, compra, recibo o tienda | Card | `size="object"` |
| Menú de fila o tarjeta | RowMenu | ⋯ |
| Formulario o confirmación | SheetDialog / ConfirmSheet | hoja en teléfono |
| Fila de ítem | Item | `size="xs"` con Checkbox `lg` |
| Cifra destacada | StatTile | `white` en hojas, `muted` sobre tarjeta |

## Product Patterns

- **Header – Pantalla** (`PageHeader`): Encabezado de cada pantalla: enlace de volver al padre, mosaico del objeto (lista, recibo, compra o tienda), título de 24/32 en la fuente display, estado a la derecha, descripción, etiquetas, datos y contador. `index` trunca el título en una línea; `detail` permite dos. Una ranura vacía no ocupa espacio. Compone: `RowIcon`, `Button variant="ghost"` (volver), `Badge`, `DataFacts`, `InlineCounter`.
- **Navigation – Barra móvil** (`TabBar`): Solo en teléfono (desde `lg` la sustituye la barra lateral). Cinco huecos: Dashboard, Lists, **Scan** (botón primario elevado con la etiqueta «Scan»), Receipts y Trips. La pestaña actual es una píldora del color de su objeto, sin otro marcador. Con una compra en curso, Trips muestra un punto verde y encima aparece la barra de la compra (`bg-slate-900`, anillo de progreso y «Continue»). Respeta el área segura inferior. Compone: `Button size="icon-2xl"`, iconos Hugeicons, barra de compra activa.
- **Navigation – Barra lateral de escritorio** (`Sidebar`): Desde `lg`. Variante `floating` que se puede ocultar. Grupos Shopping, Management y Settings; el número al final de un enlace usa `default` si algo espera acción y `secondary` si es solo informativo. La tarjeta «Shopping now» vuelve a la compra en curso. La fila activa de esta muestra es aproximada. Compone: `Sidebar` de shadcn, `Badge` de conteo, tarjeta de compra activa.
- **Navigation – Menú de cuenta** (`AccountMenu`): Se abre desde el avatar de la cabecera (en escritorio muestra además nombre y correo). Identidad, tres destinos en filas con mosaico de 36 px y «Sign Out» separado. En teléfono oscurece el fondo. Compone: `DropdownMenu`, `Avatar`, `Button`.
- **Card – Objeto (lista, compra, recibo, tienda)** (`ObjectCard`): Un solo orden: título y estado o menú, nota, etiquetas, cifra y datos, y pie con contador a la izquierda y enlace a la derecha. Si la tarjeta es navegable, el enlace del pie cubre toda la tarjeta y el menú queda por encima. Sin ítems, el pie lo dice en palabras. Compone: `Card size="object"`, `Badge`, `EntityLabel`, `DataFacts`, `InlineCounter`, `ActionLink`, `RowMenu`.
- **List – Fila de ítem** (`ItemRow`): La fila lee de izquierda a derecha: casilla de 44 px, cantidad en monoespaciada, nombre (dos líneas), nota, tienda y, a la derecha, precio o menú. En una lista la casilla significa «para la próxima compra»; en una compra significa «recogido» y tacha el nombre. Con la compra abierta el precio es el promedio («avg»); cerrada, el del recibo. Sin dato dice «No price yet». Compone: `Item size="xs"`, `Checkbox size="lg"`, `ItemQuantityChip`, `ItemNote`, `EntityLabel`, `RowMenu`.
- **List – Sección por categoría** (`CategorySection`): Agrupa ítems por categoría en listas, compras y recibos. Cabecera de 52 px con icono (en color de texto, sin color por categoría), título en mayúsculas, conteo (verde al completarse) y chevron. El contenido va en un panel `bg-muted rounded-2xl`. La barra superior lleva el contador y «Collapse All». Compone: `Card size="list"`, `Collapsible variant="section"`, `CategoryHeading`, `ListToolbar`, `ItemRow`.
- **Toolbar – Acciones de selección** (`SelectionBar`): Aparece al seleccionar filas. En teléfono flota encima de la barra de navegación (y de la barra de compra si hay una); desde `lg` se pega al pie de la tarjeta o del panel. Resumen a la izquierda y acciones a la derecha. En oscuro su color es igual al del fondo y solo la sombra la separa. `placement`: `card` (default), `panel` (footer of a list), `static` (stays in the flow, for a still picture of the bar). Los botones de esta muestra son ilustrativos. Compone: `Button`.
- **Form – Elegir una opción con búsqueda** (`ChoiceList`): Se usa dentro de hojas para elegir tienda, lista o ítem. Búsqueda arriba, estado de resultados anunciado (`aria-live`) y filas con radio, nombre, nota y dato a la derecha. La elegida lleva borde primario de 2 px. Compone: `Input type="search"`, `RadioGroup size="choice"`, `FieldLabel variant="card"`, `ScrollArea`.
- **Empty state – Primer uso** (`EmptyState`): Explica qué falta y ofrece la siguiente acción. La variante de tarjeta lleva un talón (etiqueta y conteo), un recibo fantasma (`receipt`, `list`, `items`, `trip`), título y una sola acción. La barra de escaneo se detiene con movimiento reducido. Compone: `Empty variant="ticket"`, `TornPaper surface="card"`, `GhostReceipt`, `Button`.
- **Surface – Papel de recibo** (`ReceiptPaper`): La firma visual de la marca: borde inferior dentado, línea perforada y grano de papel. Se usa en landing, autenticación, estados vacíos y pantallas de sistema; no es una tarjeta de trabajo. Rellenos: `ticket`, `sheet`, `receipt`, `empty`. Compone: `TornPaper`, `Perforation`, utilidades `receipt-torn` y `paper-grain`.
- **List – Revisión de líneas del recibo** (`ReceiptLineReview`): Cada línea leída: cantidad, nombre, precio, etiqueta de origen («Remembered», «Linked by you») o aviso («No name», «No price», en ámbar), el resultado del cruce y «Change» cuando se puede corregir. Una línea fuera queda atenuada y con el precio tachado. Los textos de resultado de la muestra son ilustrativos. Compone: `Item`, `ItemQuantityChip`, `Badge`, `Button variant="outline" size="sm"`.
- **Sheet – Precios por tienda** (`PricesByStore`): Hoja de un ítem: qué ítem es, tres cifras de compra, último precio por tienda (marcas «Cheapest» y «Usual») y la acción para cambiar la tienda habitual. Sin precios explica cómo obtenerlos y ofrece subir un recibo. Compone: `SheetDialog`, `ItemContextRow`, `StatTile variant="white"`, `EntityLabel`, `Badge`, `Alert variant="info"`.
- **Card – Gasto, tienda y fecha del recibo** (`ReceiptSpending`): Decisiones que el usuario confirma en un recibo: si cuenta en el gasto, en qué tienda fue y la fecha de compra. La fecha dice de dónde salió (leída del recibo o fecha de subida). Una tienda sin confirmar ofrece cambiarla o guardarla; sin tienda, no se guardan precios. Compone: `Card size="receipt"`, `RowIcon size="lg"`, `Switch`, `Button`, `Popover` + `Calendar`, `WarningAlert`.
- **Upload – Escanear o subir un recibo** (`ScanReceipt`): En teléfono la acción principal es escanear con la cámara; «Choose Photos» es la alternativa. En escritorio hay una zona de arrastre. Las fotos se numeran en orden, se pueden quitar y, para un recibo largo, se escanea la siguiente parte. Un archivo rechazado explica el motivo. La cámara y el ajuste de esquinas usan las variantes `on-dark`, `segment-on-dark` y `shutter` de `Button` y no tienen muestra propia. Compone: `Button size="hero|tile" variant="dropzone|dropzone-quiet"`, `Progress`, `SheetDialog`.
- **Dashboard – Tarjeta principal** (`DashboardHero`): Lo primero del dashboard: la compra en curso con su avance, o el arranque de una nueva con listas rápidas y el último viaje. Superficie `bg-slate-900` con fotografía y degradado para el contraste, una sola acción primaria. Sin listas invita a subir un recibo. Compone: `HeroSurface`, `Badge variant="on-dark"`, `Progress tone="on-dark"`, `Button`.
- **Dashboard – Primeros pasos** (`DashboardOnboarding`): Tres pasos con barra segmentada. Hecho: marca verde y texto atenuado. Actual: número primario, explicación y su única acción. Pendiente: número delineado. Compone: `Card size="spending"`, `Progress tone="track"`, `Item`, `Button size="lg"`.
- **Dashboard – Gasto del periodo** (`SpendingSummary`): Dona por tienda con total al centro, leyenda con porcentaje e importe, cambio frente al periodo anterior, promedio por recibo y categorías principales con barra. Nota fija: las compras sin recibo no se cuentan. La dona de la muestra es una aproximación en CSS y los colores de series y barras son ilustrativos. Compone: `Card`, `ChartContainer` (Recharts), `StatTile variant="white"`, `Separator`.
- **Feedback – Carga, error y sincronización** (`StateFeedback`): Todo lo que puede tardar o fallar lo dice y ofrece cómo seguir: tarjeta de estado con acciones, error con reintento, línea de sincronización («Retry») y espera con forma de recibo. Los textos de la muestra son ilustrativos. Compone: `Alert`, `Button`, `RowIcon`, `GhostReceipt`, `Skeleton`.
- **Sheet – Compartir una lista** (`ShareList`): Enlace de invitación (crear, copiar, regenerar, revocar) y personas con acceso. Revocar y quitar a alguien se confirman. Copiado cambia el botón a `secondary` con una marca. Los textos de la muestra son ilustrativos. Compone: `SheetDialog`, `Button`, `InitialsAvatar`, `Badge`, `ConfirmSheet`.
- **Form – Iniciar sesión y crear cuenta** (`AuthForm`): Sobre papel térmico (en oscuro, sobre `bg-card`): conmutador Sign In / Sign Up, Google, separador perforado, campos de 44 px, ver contraseña y una sola acción `cta`. Los errores del servidor salen en una alerta arriba. En escritorio comparte pantalla con la fotografía. Compone: `Button variant="paper-segment|paper-outline|cta"`, `Input variant="on-paper" size="lg"`, `Perforation`.

### Marketing surfaces

The landing (`/`) is the thermal-paper world and follows every foundation and rule except where UD-1 to UD-3 say otherwise.
- **UD-1 allows arbitrary values only for:** fluid `clamp()` headline sizes and their paired phone sizes with line height and tracking (down to -0.06em for display figures, -0.04em for headlines; hero at most 96px), the closing price and money stamp; the type inside the printed receipt picture; rotations, percentage widths and offsets, `ch`/`em` measures, custom grid templates and breakpoints, phone frame radii, 1.5px ruled lines and image masks. Body copy, labels (`MonoLabel size="sm"` for 11px stubs), control text, spacing between blocks and app pictures keep the theme scale.
- **UD-2 implementation:** scoped rules under `[data-testid='marketing-root']` in `src/app/(marketing)/marketing.css`, the one allowed stylesheet exception. Contrast: primary on paper 6.24, paper-sunken 5.66, card 6.75, secondary 6.08; inverse-action on night 10.04.
- **UD-3 implementation:** `forcedTheme` in `src/providers/theme-provider.tsx`, for `/`, `/privacy` and `/terms`.
- **SkipLink** (`src/components/marketing/skip-link.tsx`): first keyboard stop, `not-focus-within:sr-only`, `Button asChild size="xl"` to `#main-container`.
- One blue per view means action or checked. App pictures use the app's components with example data, are `aria-hidden` and `inert`, and are labelled as example data where they show figures. Copy lives in `src/data/constants/landing.ts`.

## Guidelines

**Creating a new component**
1. Busca en Core Components uno que haga el trabajo: el mismo rol usa el mismo componente y variante.
2. Si no, usa el nativo de shadcn o una composición. Headless propio o a medida requiere aprobación.
3. Estilo solo con los tokens y clases de Foundations; sin literales, valores arbitrarios nuevos ni clases inventadas.
4. Dale los estados de un componente parecido: hover, foco visible, pulsado, deshabilitado y, si aplica, error, carga y seleccionado.
5. Si falta un token, variante o clase, dilo como decisión abierta; no lo crees.
6. Al terminar el trabajo de UI, ejecuta el gate (`/build-app-design-system gate`) o revisa el resultado contra Rules.

**Accesibilidad:** WCAG 2.2 AA; objetivo táctil de 44px; foco visible (UD-2 on marketing pages, which also offer a skip link); texto de entrada de 16px en teléfono; el color nunca es la única señal; `aria-label` en botones de solo icono; respetar `prefers-reduced-motion`.

**Do:** volver como “Back to {parent}”; botones en Title Case que dicen lo que hacen; estados vacíos con una salida.
**Don't:** más de un primario por vista; tarjetas anidadas; emoji; recolorear el logo.
