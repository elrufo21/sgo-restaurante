# Arquitectura del frontend

El frontend organiza sus funcionalidades por dominio en `src/app`, siguiendo la estructura del frontend DNX. Cada módulo conserva sus propias páginas, rutas, componentes de negocio, stores y tipos. Esta reorganización no incorpora funcionalidades de DNX ni cambia las rutas, contratos o reglas de SGO Restaurante.

| Ubicación | Contenido |
| --- | --- |
| `src/app/main.tsx`, `App.tsx`, `routes.tsx` | Entrada de React, proveedores y composición de rutas. |
| `src/app/guards`, `layout` y `store` | Protección de rutas, estructura principal y estado global. |
| `src/app/<módulo>` | Rutas, páginas, componentes, hooks, persistencia, stores y tipos del dominio. |
| `src/app/maintenance/<submódulo>` | Formularios, páginas y otros archivos de cada área de mantenimiento. |
| `src/app/listing` | Listados genéricos y registro de sus configuraciones. |
| `src/components` | Controles, tablas y otros componentes reutilizables entre dominios. |
| `src/shared` | API, utilidades, estilos y recursos compartidos. |
| `src/form-engine` | Motor de formularios propio de SGO Restaurante. |

## Agregar o extender un módulo

Coloca el comportamiento junto al dominio correspondiente en `src/app`, registra sus rutas en el router y reutiliza los controles de `src/components`. Los imports pueden usar rutas relativas o el alias `@/`, configurado tanto en TypeScript como en Vite. La [guía de listados](listing-architecture.md) explica cómo registrar un listado genérico.

La configuración de API está en `src/shared/config/api.ts`. Las variables de entorno y las rutas públicas de la aplicación permanecen iguales.
