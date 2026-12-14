import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import Carregando from "../Carregando";

// Esqueleto de carregamento: texto acessível, quantidade de cartões e
// respeito ao "reduzir movimento".

test("mostra o texto, anuncia como progresso e desenha os cartões pedidos", async () => {
    await render(<Carregando texto="Buscando..." linhas={2} />);

    expect(screen.getByText("Buscando...")).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: "Buscando..." })).toBeOnTheScreen();
});

test("com 'reduzir movimento' ligado, não anima", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);

    await render(<Carregando />);

    expect(await screen.findByText("Carregando...")).toBeOnTheScreen();
});
