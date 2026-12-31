// Termos e privacidade. RASCUNHO: passe por um advogado antes de abrir para o público.
export const RESPONSAVEL = { nome: '', email: '' }; // vem da tela Planos, em Administrar o app
const quem = () => RESPONSAVEL.nome ? `${RESPONSAVEL.nome} (${RESPONSAVEL.email})` : 'contato ainda não preenchido';
export const LEGAL = {
  privacidade: ['Privacidade', () => [
    ['O que guardamos', 'Nome, e-mail, a descrição que você escreve, a chave Pix se você cadastrar, a sua foto de perfil e a foto do grupo se você colocar, os gastos, comentários, reações, votos e fotos que você coloca (a foto sobe sem o local onde foi feita, e só quem é do grupo vê), e os aparelhos em que você entrou.'],
    ['Para que serve', 'Para o app funcionar: dividir a conta, mostrar quem paga quem e proteger a sua conta. Não vendemos dados nem mostramos anúncio.'],
    ['Quem vê', 'Os gastos do grupo são vistos por quem está no grupo. A sua chave Pix só aparece para quem precisa pagar você. Quem administra o app vê nome, e-mail, descrição e números de uso, e pode ajudar você a recuperar a conta.'],
    ['Convite', 'O link de convite mostra a conta daquela pessoa sem precisar de cadastro. Mande só para ela.'],
    ['Senha', 'Fica guardada embaralhada, ninguém consegue ler. Para saber se ela já vazou na internet, enviamos só um pedaço de um código, nunca a senha.'],
    ['Onde fica', 'Nos servidores da Netlify, que podem estar fora do Brasil.'],
    ['Por quanto tempo', 'Enquanto a sua conta existir. O registro de acessos, com o endereço de internet pela metade, some depois de 180 dias.'],
    ['Seus direitos', 'Você pode ver, corrigir, baixar e apagar os seus dados. Em Minha conta dá para corrigir e apagar. A foto de perfil e as fotos que você pôs no álbum somem junto. O seu nome continua nos grupos, para a conta dos outros fechar.'],
    ['Fale com a gente', `Responsável pelos dados: ${quem()}.`]]],
  termos: ['Termos de uso', () => [
    ['O que o app faz', 'Anota gastos e calcula quem paga quem. O app não é banco, não guarda e não movimenta dinheiro. O Pix é feito por você, no seu banco.'],
    ['O que é com você', 'Lançar os valores certos, conferir o nome antes de pagar e guardar a sua senha.'],
    ['Combinado entre amigos', 'O que está no app é o que o grupo registrou. Se alguém discordar, usem Avisar que tem erro e resolvam entre vocês.'],
    ['O que não pode', 'Usar o nome de outra pessoa, cobrar o que não existe, tentar entrar no grupo dos outros ou sobrecarregar o serviço. A conta pode ser bloqueada.'],
    ['Plano pago', 'O valor aparece antes de pagar e vale para aquele grupo, pelo tempo informado. Não renova sozinho. Quando acaba, nada é apagado: o grupo só volta aos limites do grátis. Compra pela internet pode ser cancelada em até 7 dias.'],
    ['Se der problema', 'Fazemos cópia de cada alteração, mas nenhum serviço é livre de falha. Você pode baixar uma cópia do grupo quando quiser.'],
    ['Fale com a gente', `Responsável pelo app: ${quem()}.`]]],
};
// Contato para evento grande: WhatsApp se tiver, senão e-mail
const PEDIDO = 'Oi! Quero usar o Racha Aí em um evento grande. Quantas pessoas: ___. Quando: ___. O que precisa: ___.';
export const linkFala = f => f.zap ? `https://wa.me/${f.zap.replace(/\D/g, '')}?text=${encodeURIComponent(PEDIDO)}` : `mailto:${encodeURIComponent(f.email).replace('%40', '@')}?subject=${encodeURIComponent('Racha Aí para evento grande')}&body=${encodeURIComponent(PEDIDO)}`;
