import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

/**
 * Função utilitária para formatação segura de datas
 * Resolve problemas de timezone convertendo qualquer data para string local
 */
export const formatDateSafe = (dateInput: string | Date | null | undefined, formatString: string = "dd/MM/yyyy"): string => {
  try {
    // Verificar se o input é válido
    if (!dateInput) {
      return 'Data não disponível';
    }
    
    let date: Date;
    
    if (typeof dateInput === 'string') {
      // Formato PostgreSQL sem separador T: "2026-05-06 13:13:09.565982" ou "2026-05-06 00:00:00"
      // Extrair apenas a parte da data e parsear ao meio-dia local para evitar deslocamento de fuso
      if (dateInput.match(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/)) {
        const datePart = dateInput.split(' ')[0]; // "2026-05-06"
        date = new Date(datePart + 'T12:00:00'); // Meio-dia, sem timezone = local
      }
      // Se a string contém apenas data (YYYY-MM-DD), adiciona horário meio-dia para evitar problemas de timezone
      else if (dateInput.match(/^\d{4}-\d{2}-\d{2}$/)) {
        date = new Date(dateInput + 'T12:00:00');
      } 
      // Se a string contém timestamp completo ISO com T
      // Extrai a data em UTC para evitar deslocamento de fuso no navegador (ex: BRT -3h)
      // "2026-05-06T00:00:00.000Z" → UTC date "2026-05-06" → meio-dia local → correto
      else if (dateInput.includes('T')) {
        const parsed = new Date(dateInput);
        if (!isNaN(parsed.getTime())) {
          const utcDate = parsed.toISOString().split('T')[0];
          date = new Date(utcDate + 'T12:00:00');
        } else {
          date = parsed;
        }
      }
      // Outros formatos
      else {
        date = new Date(dateInput + 'T12:00:00');
      }
    } else {
      date = dateInput;
    }
    
    // Verifica se a data é válida
    if (isNaN(date.getTime())) {
      return 'Data inválida';
    }
    
    return format(date, formatString, { locale: ptBR });
  } catch (error) {
    console.warn('Erro ao formatar data:', error, 'Input:', dateInput);
    return 'Data não disponível';
  }
};

/**
 * Formata data para exibição completa (ex: "sexta-feira, 27 de julho de 2025")
 */
export const formatEventDateSafe = (dateInput: string | Date | null | undefined): string => {
  return formatDateSafe(dateInput, "EEEE, dd 'de' MMMM 'de' yyyy");
};

/**
 * Formata data simples (ex: "27/07/2025")
 */
export const formatDateSimpleSafe = (dateInput: string | Date | null | undefined): string => {
  return formatDateSafe(dateInput, "dd/MM/yyyy");
};

/**
 * Formata data para input HTML (YYYY-MM-DD)
 */
export const formatDateForInput = (dateInput: string | Date): string => {
  try {
    let date: Date;
    
    if (typeof dateInput === 'string') {
      if (dateInput.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return dateInput; // Já está no formato correto
      }
      date = new Date(dateInput);
    } else {
      date = dateInput;
    }
    
    if (isNaN(date.getTime())) {
      return '';
    }
    
    return format(date, "yyyy-MM-dd");
  } catch (error) {
    console.warn('Erro ao formatar data para input:', error);
    return '';
  }
};