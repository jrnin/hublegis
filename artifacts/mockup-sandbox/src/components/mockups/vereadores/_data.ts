// Demonstration data only. Portraits are cropped from the user-supplied reference.
// They do not represent the official composition of Espinosa's municipal council.
const names = ['Antônio Carlos', 'Marcos Vinícius', 'Juliana Ribeiro', 'Paulo Henrique', 'André Martins', 'Carlos Eduardo', 'João Batista', 'Luísa Fernandes', 'Ricardo Alves'];
const offices = ['Presidente', 'Vice-presidente', '1ª Secretária', '2º Secretário'];
const parties = ['MDB', 'PSD', 'UNIÃO', 'PP', 'PT', 'PL', 'PSDB', 'REPUBLICANOS', 'PSB'];

export function getCouncilorsForYear(year: number) {
  return names.map((name, index) => {
    const factor = Math.max(1, year - 2022);
    const activities = {
      indicacoes: 6 + index * factor,
      requerimentos: 2 + index,
      oficios: 3 + factor,
      emendas: index % 3,
      projetosLei: 2 + index % 4,
      mocoes: 1 + index % 3,
    };
    const presente = 20 + factor - index % 4;
    const ausente = index % 4;
    return {
      id: `demo-${index + 1}`,
      name,
      office: offices[index] || 'Vereador',
      isBoard: index < 4,
      partido: parties[index],
      profileImageUrl: `/__mockup/images/vereadores-reference/portrait-${index + 1}.png`,
      presence: { presente, ausente, percentage: Math.round(presente / (presente + ausente) * 100) },
      activities: { ...activities, total: Object.values(activities).reduce((sum, count) => sum + count, 0) },
      occupation: 'Parlamentar',
      legislature: '2025–2028',
      biography: 'Perfil demonstrativo para avaliação visual. As informações e métricas oficiais serão obtidas dos registros da Câmara quando esta proposta for integrada ao portal.',
    };
  });
}

export type DemoCouncilor = ReturnType<typeof getCouncilorsForYear>[number];
