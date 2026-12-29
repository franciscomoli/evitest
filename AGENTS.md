# Instrucciones para trabajar en EviTest

Antes de cambiar la aplicación:

1. Lee [CONTEXT.md](CONTEXT.md) como mapa para retomar el proyecto y [docs/DEVELOPMENT_CONTEXT.md](docs/DEVELOPMENT_CONTEXT.md) para entender los módulos, flujos y reglas vigentes.
2. Revisa `git status`, la rama actual y los commits recientes. Conserva cualquier cambio local preexistente.
3. Consulta el código, el esquema, las migraciones y las pruebas actuales antes de asumir que una regla descrita aquí sigue vigente. Son la fuente de verdad de la implementación.
4. Si una solicitud cambia una regla funcional o una decisión persistente, actualiza también [docs/DECISIONS.md](docs/DECISIONS.md) y el contexto si hace falta.
5. No guardes credenciales, valores de `.env`, datos personales ni secretos en documentación, ejemplos, pruebas o commits.
6. Sigue el alcance que indique el usuario. No ejecutes pruebas, despliegues, commits ni pushes si no los pidió o autorizó.

## Estructura principal

- `frontend/`: SPA web en JavaScript, HTML y CSS.
- `backend/`: API Express, MySQL, OCR, generación de documentos y migraciones.
- `ios/`: cliente nativo SwiftUI.
- `tests/`: pruebas unitarias, API y navegador.
- `README.md`: instalación, operación local, QA y despliegue.
