import { render, screen, fireEvent } from "@testing-library/react-native";
import Aviso from "../Aviso";

// Testes de componente: a faixa de feedback usada no topo das telas.

describe("<Aviso />", () => {
    test("mostra o texto recebido", async () => {
        await render(<Aviso tipo="erro" texto="Servidor fora do ar" />);

        expect(screen.getByText("Servidor fora do ar")).toBeOnTheScreen();
    });

    test("sem aoTentarNovamente não mostra botão", async () => {
        await render(<Aviso tipo="atencao" texto="Atenção" />);

        expect(screen.queryByText("Tentar novamente")).toBeNull();
    });

    test("chama aoTentarNovamente ao tocar no botão", async () => {
        // Arrange
        const aoTentarNovamente = jest.fn();
        await render(<Aviso tipo="erro" texto="Falhou" aoTentarNovamente={aoTentarNovamente} />);

        // Act
        await fireEvent.press(screen.getByText("Tentar novamente"));

        // Assert
        expect(aoTentarNovamente).toHaveBeenCalledTimes(1);
    });

    test("aceita texto personalizado no botão", async () => {
        await render(
            <Aviso tipo="sucesso" texto="Ok" aoTentarNovamente={() => {}} textoDoBotao="Abrir ajustes" />
        );

        expect(screen.getByText("Abrir ajustes")).toBeOnTheScreen();
    });
});
