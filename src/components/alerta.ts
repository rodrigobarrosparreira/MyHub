import { Alert, AlertButton } from "react-native";
import { vibrar } from "../device/vibracao";

/**
 * Alert.alert com feedback tátil. Todas as telas usam esta função no lugar do
 * Alert.alert direto, para a vibração seguir a mesma regra no app inteiro:
 *
 *   - com botões (pedido de confirmação, ex.: "Apagar?"): vibração de aviso;
 *   - sem botões (erro, formulário inválido): vibração de erro.
 */
export function alertar(titulo: string, mensagem?: string, botoes?: AlertButton[]): void {
    if (botoes === undefined) {
        vibrar("erro");
        Alert.alert(titulo, mensagem);
        return;
    }

    vibrar("aviso");
    Alert.alert(titulo, mensagem, botoes);
}
