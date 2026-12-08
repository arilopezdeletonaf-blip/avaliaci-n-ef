# Avaliación EF

Aplicación web para la evaluación continua del alumnado de Educación Física. Proyecto de la asignatura *Método científico y tecnología* (CAFYD).

- **Profesorado:** crea grupos, registra cada clase (asistencia y 7 ítems de actitud), anota las marcas de las pruebas, consulta las notas calculadas y cierra el trimestre.
- **Alumnado:** se une al grupo con un código y consulta sus notas, sus pruebas y el registro de cada clase.

## Arquitectura

| Parte | Tecnología |
|---|---|
| Interfaz | HTML + CSS + JavaScript (sin compilación) — `index.html`, `styles.css`, `app.js` |
| Base de datos y login | Supabase (PostgreSQL + Auth) |
| Publicación | Cloudflare Pages, conectado a este repositorio |

### Del modelo entidad-relación a la base de datos

Cada entidad y cada relación n:m del diagrama es una tabla (`supabase/migrations/20261207000001_esquema.sql`).
Las relaciones 1:n (MÍDESE EN, PUNTÚASE CON, OBTÉN, FINALIZA EN) son claves ajenas.

**Las notas no se guardan: se calculan.** Estas vistas SQL las recalculan cada vez:

| Vista | Qué calcula |
|---|---|
| `v_nota_dia` | Nota de cada clase: 1 punto por 👍/✓, 0,5 por ☐ y 0 por 👎/✗, sobre 10 |
| `v_nota_diaria` | Media de las clases del trimestre |
| `v_marca_conta` | Mejor intento (o media) de cada prueba |
| `v_nota_proba` | Nota con el baremo según la edad en la fecha de la prueba y el sexo |
| `v_media_tipo` | Media ponderada (PERTENCEN A) de las pruebas físicas y escritas |
| `v_nota_trimestre` | Combinación con los porcentajes (AVALÍANSE o los de la evaluación por defecto) |
| `v_nota_final` | Ponderación de los trimestres (CONTÉN) |

La tabla `notas` solo guarda la nota **oficial** cuando el profesor pulsa «Pechar trimestre».

### Añadidos al modelo

- `user_id` en PROFESORES y ALUMNOS, para enlazarlos con las cuentas de acceso.
- `curso` en REXISTRA (p. ej. «2º ESO»), porque PERTENCEN A y CONTÉN dependen del curso.
- Porcentajes por defecto en AVALIACIÓN, que se usan si el alumno no tiene adaptación.
- Tabla `codigos_clase`, con el código que usa el alumnado para unirse a un grupo.

### Seguridad (RLS)

- Un profesor solo ve y modifica los datos del alumnado que tiene en REXISTRA.
- Cada alumno solo puede **leer** sus propios datos.
- Los catálogos (pruebas, baremos, trimestres…) los puede leer todo el mundo, pero solo los modifica el profesorado.

## Puesta en marcha

1. **Supabase → Authentication → URL Configuration:** pon como *Site URL* la dirección de Cloudflare Pages (p. ej. `https://avaliacion-ef.pages.dev`). Para hacer pruebas rápidas, puedes desactivar *Confirm email* en *Authentication → Providers → Email*.
2. **Cloudflare → Workers & Pages → Create → Pages → Connect to Git:** elige este repositorio.
   - Framework preset: *None*
   - Build command: *(vacío)*
   - Build output directory: `/`
3. Cada `git push` a `main` publica la nueva versión automáticamente.

Para probarlo en local: `npx serve .` y abre `http://localhost:3000`.

## Datos de ejemplo

`20261207000002_datos_exemplo.sql` carga los ejemplos del simulador: tres pruebas, baremos de 13 y 14 años, los trimestres de 2026-27 y la evaluación de 2º ESO. Los baremos son **inventados**: hay que sustituirlos por los reales en *Configuración*.
