import { expect, test } from "@playwright/test";

const sufijo = Date.now().toString(36).slice(-6).toUpperCase();

test.describe("tooltip de reglas de elegibilidad en lista de sorteos", () => {
  test("muestra las reglas al pasar el cursor sobre el badge", async ({
    page,
  }) => {
    const request = page.request;
    const loginRes = await request.post("/api/auth/login", {
      data: {
        identificador: process.env.ADMIN_INITIAL_USER ?? "admin",
        password: process.env.ADMIN_INITIAL_PASSWORD ?? "Admin123!",
      },
    });
    expect(loginRes.status()).toBe(200);

    const eventoRes = await request.post("/api/eventos", {
      data: {
        codigo: `TIP-${sufijo}`,
        nombre: `Evento Tooltip ${sufijo}`,
        fechaInicio: "2026-12-01T18:00",
        fechaFin: "2026-12-01T23:00",
      },
    });
    expect(eventoRes.status()).toBe(201);
    const { data: evento } = await eventoRes.json();

    const sorteoRes = await request.post(
      `/api/eventos/${evento.id}/sorteos`,
      {
        data: {
          nombre: `Sorteo Tooltip ${sufijo}`,
          cantidadGanadores: 2,
        },
      },
    );
    expect(sorteoRes.status()).toBe(201);
    const { data: sorteo } = await sorteoRes.json();

    const reglaRes = await request.post(
      `/api/eventos/${evento.id}/sorteos/${sorteo.id}/reglas`,
      {
        data: {
          entidad: "EMPLEADO",
          campo: "departamento",
          operador: "IGUAL",
          valor: "Ventas",
        },
      },
    );
    expect(reglaRes.status()).toBe(201);

    await page.goto(`/eventos/${evento.id}/sorteos`);

    const badge = page.getByText(/^\d+ reglas?$/).first();
    await expect(badge).toBeVisible();

    // El contenido no existe hasta abrir el tooltip
    await expect(
      page.getByText("Reglas de elegibilidad"),
    ).not.toBeVisible();

    // El hover puede dispararse antes de la hidratación; se reintenta hasta que abra
    const contenido = page.locator('[data-slot="tooltip-content"]');
    await expect(async () => {
      await page.mouse.move(0, 0);
      await badge.hover();
      await expect(contenido).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 10_000 });

    await expect(contenido).toContainText("Reglas de elegibilidad");
    await expect(contenido).toContainText("Empleado");
    await expect(contenido).toContainText("Departamento");
    await expect(contenido).toContainText("es igual a");
    await expect(contenido).toContainText("Ventas");
  });

  test("sorteo sin reglas muestra el mensaje de elegibilidad abierta", async ({
    page,
  }) => {
    const request = page.request;
    const loginRes = await request.post("/api/auth/login", {
      data: {
        identificador: process.env.ADMIN_INITIAL_USER ?? "admin",
        password: process.env.ADMIN_INITIAL_PASSWORD ?? "Admin123!",
      },
    });
    expect(loginRes.status()).toBe(200);

    const eventoRes = await request.post("/api/eventos", {
      data: {
        codigo: `TSR-${sufijo}`,
        nombre: `Evento Sin Reglas ${sufijo}`,
        fechaInicio: "2026-12-01T18:00",
        fechaFin: "2026-12-01T23:00",
      },
    });
    const { data: evento } = await eventoRes.json();

    await request.post(`/api/eventos/${evento.id}/sorteos`, {
      data: { nombre: `Sorteo Libre ${sufijo}`, cantidadGanadores: 1 },
    });

    await page.goto(`/eventos/${evento.id}/sorteos`);

    const badge = page.getByText("0 reglas").first();
    await expect(badge).toBeVisible();

    const contenido = page.locator('[data-slot="tooltip-content"]');
    await expect(async () => {
      await page.mouse.move(0, 0);
      await badge.hover();
      await expect(contenido).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 10_000 });

    await expect(contenido).toContainText(
      "cualquier participante elegible puede ganar",
    );
  });
});
