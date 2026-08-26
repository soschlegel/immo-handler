import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma';

async function main() {
  console.log('🌱 Seed: alle Daten werden gelöscht und neu angelegt…');

  await prisma.transaction.deleteMany();
  await prisma.document.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.propertyTax.deleteMany();
  await prisma.loan.deleteMany();
  await prisma.contract.deleteMany();
  await prisma.tenancy.deleteMany();
  await prisma.property.deleteMany();
  await prisma.user.deleteMany();
  await prisma.setting.deleteMany();

  const passwordHash = await bcrypt.hash('test1234', 12);
  await prisma.user.create({
    data: { email: 'test@immo.local', passwordHash, name: 'Test Editor', role: 'EDITOR' },
  });
  await prisma.user.create({
    data: { email: 'viewer@immo.local', passwordHash, name: 'Test Viewer', role: 'VIEWER' },
  });
  await prisma.setting.create({ data: { key: 'registration_enabled', value: 'false' } });

  const haus = await prisma.property.create({
    data: {
      name: 'Musterweg 4 (selbstgenutzt)',
      street: 'Musterweg 4',
      zip: '12345',
      city: 'Musterstadt',
      usage: 'SELF_OCCUPIED',
      unitNumber: '99.1000 / Haus 2',
      coOwnershipShare: '1/19 Miteigentumsanteil',
      manager: 'Muster Hausverwaltung GmbH',
      livingArea: 130,
      notes: 'WEG Musterweg 2-6',
    },
  });

  const wohnung = await prisma.property.create({
    data: {
      name: 'ETW Musterstraße 12 (vermietet)',
      street: 'Musterstraße 12',
      zip: '12345',
      city: 'Musterstadt',
      usage: 'RENTED',
      purchaseDate: new Date('2019-06-01'),
      purchasePrice: 185000,
      livingArea: 68,
      yearBuilt: 1996,
    },
  });

  await prisma.tenancy.create({
    data: {
      propertyId: wohnung.id,
      tenantName: 'Familie Beispiel',
      startDate: new Date('2020-02-01'),
      coldRent: 620,
      additionalCosts: 180,
      deposit: 1860,
    },
  });

  await prisma.contract.create({
    data: {
      propertyId: haus.id,
      category: 'MANAGEMENT',
      name: 'WEG-Verwaltung',
      provider: 'Muster Hausverwaltung GmbH',
      annualCost: 349.32,
    },
  });
  await prisma.contract.create({
    data: {
      propertyId: wohnung.id,
      category: 'INSURANCE',
      name: 'Wohngebäudeversicherung',
      provider: 'Beispiel Versicherung AG',
      contractNumber: 'VS-123456',
      annualCost: 320,
      endDate: new Date(new Date().getFullYear() + 1, 0, 1),
      cancellationPeriod: '3 Monate zum Jahresende',
    },
  });

  await prisma.loan.create({
    data: {
      propertyId: wohnung.id,
      lender: 'Musterbank eG',
      loanNumber: 'DA-987654',
      originalAmount: 150000,
      interestRate: 1.45,
      fixedUntil: new Date('2029-06-30'),
      monthlyRate: 545,
      startDate: new Date('2019-06-01'),
      remainingBalance: 121500,
    },
  });

  await prisma.propertyTax.create({
    data: { propertyId: haus.id, year: 2025, annualAmount: 380, assessmentNumber: 'GS-1102' },
  });
  await prisma.propertyTax.create({
    data: { propertyId: wohnung.id, year: 2025, annualAmount: 290, assessmentNumber: 'GS-0068' },
  });

  await prisma.ticket.create({
    data: {
      propertyId: haus.id,
      title: 'Umwälzpumpe prüfen',
      description: 'Heizungsfirma hat 2025 die Umwälzpumpe getauscht — Garantie im Blick behalten.',
      status: 'OPEN',
      priority: 'MEDIUM',
      category: 'Heizung',
    },
  });
  await prisma.ticket.create({
    data: {
      propertyId: wohnung.id,
      title: 'Nebenkostenabrechnung 2025 erstellen',
      status: 'OPEN',
      priority: 'HIGH',
      category: 'Abrechnung',
      dueDate: new Date(new Date().getFullYear(), 11, 31),
    },
  });

  const year = 2025;
  for (let m = 0; m < 12; m++) {
    await prisma.transaction.create({
      data: {
        propertyId: wohnung.id,
        type: 'INCOME',
        category: 'Miete',
        amount: 620,
        date: new Date(Date.UTC(year, m, 1)),
        description: `Kaltmiete ${m + 1}/${year}`,
      },
    });
    await prisma.transaction.create({
      data: {
        propertyId: wohnung.id,
        type: 'INCOME',
        category: 'Nebenkostenvorauszahlung',
        amount: 180,
        date: new Date(Date.UTC(year, m, 1)),
        taxRelevant: true,
      },
    });
  }
  await prisma.transaction.create({
    data: {
      propertyId: haus.id,
      type: 'EXPENSE',
      category: 'Hausgeld',
      amount: 2960.04,
      date: new Date(Date.UTC(year, 11, 31)),
      description: 'Hausgeld gesamt 2025 (WEG)',
    },
  });
  await prisma.transaction.create({
    data: {
      propertyId: wohnung.id,
      type: 'EXPENSE',
      category: 'Zinsen',
      amount: 1740,
      date: new Date(Date.UTC(year, 11, 31)),
      description: 'Darlehenszinsen 2025',
    },
  });

  console.log('✅ Seed abgeschlossen.');
  console.log('   EDITOR: test@immo.local / test1234');
  console.log('   VIEWER: viewer@immo.local / test1234');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
