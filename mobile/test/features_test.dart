import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/features/galaxy/matrix.dart';
import 'package:scouthub_mobile/features/galaxy/zones.dart';
import 'package:scouthub_mobile/features/reports/player_card.dart';
import 'package:scouthub_mobile/features/reports/report_page.dart';

import 'support.dart';

/// Relève, Copilot, reports and the Galaxy matrix.
void main() {
  setUpAll(loadFonts);

  Map<String, Object?> kid(int id, String name, int model) {
    final talent = jsonDecode(jsonEncode((recorded['responses'] as Map)['GET /talents']['talents'][0])) as Map<String, Object?>;
    return {...talent, 'id': id, 'name': name, 'age': 18, 'playsLike': {'id': model, 'name': 'Kylian Mbappé', 'club': 'Real Madrid', 'clubId': 418, 'similarity': 94.0}};
  }

  testWidgets('la relève: the torn poster and the teenager who copies the star', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /twins/players/${id('mbappe')}'] = (200, heir());
    bench.server.answers['GET /talents'] = (200, {
      'talents': [kid(501, 'Nassim Larbi', id('mbappe')), kid(502, 'Ilan Moreau', id('mbappe')), kid(503, 'Autre Modèle', 999)],
    });
    await tester.pumpWidget(bench.app(start: '/releve?joueur=${id('mbappe')}'));
    await tester.settle();

    expect(find.text('La relève de Kylian Mbappé'), findsOneWidget);
    expect(find.text('LA STAR'), findsOneWidget);
    expect(find.text('LA RELÈVE'), findsOneWidget);
    expect(find.textContaining('Wael Mohya'), findsWidgets);
    expect(find.textContaining('de jeu en commun'), findsNothing);
    expect(find.textContaining('moins cher'), findsNothing);
    expect(find.byIcon(Icons.arrow_back_rounded), findsNothing);
    await tester.scrollTo(find.textContaining('Nassim Larbi'));
    await tester.settle(6);
    expect(find.textContaining('Nassim Larbi'), findsOneWidget);
    expect(find.textContaining('Ilan Moreau'), findsOneWidget);
    expect(find.textContaining('Autre Modèle'), findsNothing);
    expect(bench.server.requests.where((r) => r.$2 == '/twins/players/${id('mbappe')}'), isNotEmpty);
    expect(bench.server.requests.where((r) => r.$2 == '/talents'), isNotEmpty);
  });

  testWidgets('la relève: the picker opens the page of the chosen star', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /twins/players/${id('mbappe')}'] = (200, heir());
    await tester.pumpWidget(bench.app(start: '/releve'));
    await tester.settle();

    expect(find.text('Qui est'), findsOneWidget);
    expect(find.text('votre star ?'), findsOneWidget);
    final star = find.bySemanticsLabel('La relève de Kylian Mbappé');
    await tester.ensureVisible(star);
    await tester.settle();
    await tester.tap(star);
    await tester.settle();

    expect(find.text('La relève de Kylian Mbappé'), findsOneWidget);
    expect(find.textContaining('Wael Mohya'), findsWidgets);
  });

  testWidgets('la relève: nobody younger plays like him yet', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    final empty = jsonDecode(jsonEncode(recorded['responses']['GET /twins/players/${id('mbappe')}'])) as Map<String, Object?>;
    empty['twins'] = <Object?>[];
    bench.server.answers['GET /twins/players/${id('mbappe')}'] = (200, empty);
    await tester.pumpWidget(bench.app(start: '/releve?joueur=${id('mbappe')}'));
    await tester.settle();

    expect(find.text('Personne.'), findsOneWidget);
    expect(find.text('Pas encore.'), findsOneWidget);
    expect(find.text('Choisir une autre star'), findsOneWidget);
  });

  testWidgets('Copilot answers with citations and keeps the conversation', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/copilot'));
    await tester.settle();

    expect(find.text('Copilot'), findsOneWidget);
    expect(find.text('Rapports (3)'), findsOneWidget);
    expect(find.text('Écrire un rapport'), findsOneWidget);
    expect(find.text('Quels joueurs sont décrits comme en progression ?'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'Qui progresse le plus ?');
    await tester.pump();
    await tester.tap(find.text('Enregistrer'));
    await tester.pump();
    expect(find.byType(InputChip), findsOneWidget);

    await tester.tap(find.text('Demander'));
    await tester.settle();
    final asked = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/copilot/ask').single;
    expect(asked.$3, {'question': 'Qui progresse le plus ?'});
    await tester.scrollTo(find.textContaining('PASSAGES CITÉS'));
    expect(find.textContaining('avant-centre complet'), findsWidgets);
    expect(find.text('Ouvrir le rapport'), findsNWidgets(2));

    await tester.scrollTo(find.text('+ Nouvelle'), step: -220);
    await tester.tap(find.text('+ Nouvelle'));
    await tester.settle();
    expect(find.text('Quels joueurs sont décrits comme en progression ?'), findsOneWidget);

    await tester.tap(find.text('Qui progresse le plus ?').first);
    await tester.settle();
    await tester.scrollTo(find.text('Ouvrir le rapport').first);
    expect(find.textContaining('avant-centre complet'), findsWidgets);
  });

  test('playersInQuestion finds the players a question names, and only them', () async {
    final bench = await Bench.create();

    final found = await playersInQuestion(bench.api, 'Que sait-on de Lamine Yamal et de Mbappé ?');
    expect(found.map((p) => p.id), containsAll([937958, id('mbappe')]));
    expect(found, hasLength(2));

    final compared = await playersInQuestion(bench.api, 'Compare Mbappé et Yamal, qui est le plus rapide ?');
    expect(compared.map((p) => p.id), containsAll([937958, id('mbappe')]));

    expect(await playersInQuestion(bench.api, 'Donne-moi les limites les plus fréquentes'), isEmpty);
    expect(await playersInQuestion(bench.api, 'Quels joueurs sont en progression ?'), isEmpty);
  });

  testWidgets('Copilot shows a card for the player a question names', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/copilot'));
    await tester.settle();

    await tester.enterText(find.byType(TextField), 'Que sait-on de Lamine Yamal ?');
    await tester.pump();
    await tester.tap(find.text('Demander'));
    await tester.settle();

    expect(find.textContaining('JOUEUR REPÉRÉ'), findsOneWidget);
    expect(find.text('Lamine Yamal'), findsOneWidget);
    expect(find.textContaining('Ailier droit'), findsWidgets);
    expect(bench.server.requests.where((r) => r.$1 == 'GET' && r.$2 == '/players'), isNotEmpty);
  });

  testWidgets('Copilot toggles the chat provider until restart', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /copilot/provider'] = (200, {'provider': 'ollama', 'groqAvailable': true});
    bench.server.answers['POST /copilot/provider'] = (200, {'provider': 'groq', 'groqAvailable': true});
    await tester.pumpWidget(bench.app(start: '/copilot'));
    await tester.settle();

    await tester.tap(find.text('IA : Local'));
    await tester.settle();

    expect(find.text('IA : Groq'), findsOneWidget);
    final posted = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/copilot/provider').single;
    expect(posted.$3, {'provider': 'groq'});
  });

  testWidgets('Copilot library opens a report: sommaire, player and related reports', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/copilot?rapports=1'));
    await tester.settle();

    expect(find.text('La mémoire du Copilot'), findsNothing);
    expect(find.text('3 au total'), findsOneWidget);
    await tester.tap(find.text('Kylian Mbappé — avant-centre complet'));
    await tester.settle();

    expect(find.byType(ReportPage), findsOneWidget);
    expect(find.text('Kylian Mbappé — avant-centre complet'), findsOneWidget);
    expect(find.bySemanticsLabel('Sommaire du rapport'), findsOneWidget);
    expect(find.textContaining('par aymen'), findsOneWidget);
    await tester.scrollTo(find.text('AUSSI SUR CE JOUEUR'));
    expect(find.text('Kylian Mbappé — vitesse et duel'), findsOneWidget);
    expect(find.text('Observation sans joueur'), findsNothing);
    await tester.scrollTo(find.text('Modifier'));
    expect(find.text('Modifier'), findsOneWidget);
    expect(find.text('Supprimer'), findsOneWidget);
  });

  testWidgets('Copilot writes a structured report from URL parameters', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['POST /reports'] = (201, {'id': 99, 'title': 'Match à domicile', 'playerId': id('mbappe'), 'chunks': 2});
    await tester.pumpWidget(bench.app(start: '/copilot?ecrire=1&player=${id('mbappe')}'));
    await tester.settle();

    final sheet = find.byType(BottomSheet);
    expect(sheet, findsOneWidget);
    expect(find.text('Écrire un rapport'), findsWidgets);
    expect(find.text('Kylian Mbappé'), findsWidgets);
    await tester.scrollTo(find.text('Importer un PDF'));
    expect(find.text('Importer un PDF'), findsOneWidget);
    await tester.scrollTo(find.widgetWithText(TextField, 'Titre'), step: -220);
    await tester.enterText(find.descendant(of: sheet, matching: find.widgetWithText(TextField, 'Titre')), 'Match à domicile');
    await tester.tap(find.text('Contexte'));
    await tester.pump();
    final area = find.descendant(of: sheet, matching: find.byType(TextField)).last;
    await tester.enterText(area, 'Match à domicile, 17e journée, entré en jeu à la 60e.');
    await tester.pump();
    await tester.tap(find.text('Enregistrer le rapport'));
    await tester.settle();

    final posted = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/reports').single;
    final body = posted.$3 as Map;
    expect(body['title'], 'Match à domicile');
    expect(body['playerId'], id('mbappe'));
    expect(body['body'], contains('Contexte\n\nMatch à domicile, 17e journée, entré en jeu à la 60e.'));
    expect(find.text('Importer un PDF'), findsNothing);
  });

  testWidgets('a URL model prefills the report form for the player', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/copilot?ecrire=1&player=${id('mbappe')}&modele=analyse'));
    await tester.settle();

    expect(find.widgetWithText(TextField, 'Analyse complète — Kylian Mbappé'), findsOneWidget);
    expect(find.text('Toutes les zones'), findsNothing);
  });

  testWidgets('the reports routes list, search and write for one player', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/rapports'));
    await tester.settle();

    expect(find.text('Rapports'), findsOneWidget);
    expect(find.text('Kylian Mbappé — avant-centre complet'), findsOneWidget);
    expect(find.text('Observation sans joueur'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'vitesse');
    await tester.pump(const Duration(milliseconds: 450));
    await tester.settle();
    expect(bench.server.requests.where((r) => r.$2 == '/reports').length, greaterThanOrEqualTo(2));
    expect(find.text('Kylian Mbappé — vitesse et duel'), findsOneWidget);
    expect(find.text('Observation sans joueur'), findsNothing);

    await tester.pumpWidget(KeyedSubtree(key: const ValueKey('player'), child: bench.app(start: '/joueurs/${id('mbappe')}/rapports?nom=Kylian%20Mbapp%C3%A9')));
    await tester.settle();
    expect(find.text('Rapports de Kylian Mbappé'), findsOneWidget);
  });

  testWidgets('the phone bar uses the six web destinations and Menu reaches the rest', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    matchDays(bench);
    bench.server.answers['GET /galaxy'] = (200, galaxy());
    await tester.pumpWidget(bench.app(start: '/'));
    await tester.settle();
    if (find.text('Tout passer').evaluate().isNotEmpty) {
      await tester.tap(find.text('Tout passer'));
      await tester.settle();
    }

    final bar = find.byKey(const ValueKey('phone-bar'));
    expect(bar, findsOneWidget);
    for (final label in ['Matchs', 'La relève', 'Talents', 'Shortlist', 'IA', 'Menu']) {
      expect(find.descendant(of: bar, matching: find.text(label)), findsOneWidget);
    }

    Future<void> barTap(String label) => tester.tap(find.descendant(of: bar, matching: find.text(label)));

    await barTap('Matchs');
    await tester.settle();
    expect(find.text('Ils ont joué'), findsOneWidget);

    await barTap('Shortlist');
    await tester.settle();
    expect(find.text('Suivis'), findsOneWidget);

    await barTap('La relève');
    await tester.settle();
    expect(find.text('Qui est'), findsOneWidget);
    expect(bar, findsOneWidget);

    await barTap('IA');
    await tester.settle();
    expect(find.text('Copilot'), findsOneWidget);
    expect(bar, findsOneWidget);

    await barTap('Menu');
    await tester.settle();
    expect(find.text('Observer un joueur'), findsOneWidget);
    expect(find.text('Player Galaxy'), findsOneWidget);
    await tester.tap(find.text('Joueurs'));
    await tester.settle();
    expect(find.text('Joueurs'), findsWidgets);
    expect(bar, findsOneWidget);

    await barTap('Menu');
    await tester.settle();
    await tester.ensureVisible(find.text('Carnet'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Carnet'));
    await tester.settle();
    expect(find.text('Observer un joueur'), findsNothing);
    expect(find.text('Carnet'), findsWidgets);
    expect(bar, findsOneWidget);

    await barTap('Menu');
    await tester.settle();
    await tester.tap(find.text('Player Galaxy'));
    await tester.settle();
    expect(find.text('Observer un joueur'), findsNothing);
    expect(find.byKey(const ValueKey('phone-bar')), findsNothing);
    expect(find.text('Player Galaxy'), findsOneWidget);
  });

  testWidgets('player and notebook entry points open the shell destinations', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /twins/players/${id('mbappe')}'] = (200, heir());
    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}'));
    await tester.settle();

    await tester.scrollTo(find.text('Trouver sa relève'));
    await tester.dragFrom(const Offset(20, 520), const Offset(0, -170));
    await tester.settle();
    await tester.tap(find.text('Trouver sa relève'));
    await tester.settle();
    expect(find.text('La relève de Kylian Mbappé'), findsOneWidget);
    expect(find.byKey(const ValueKey('phone-bar')), findsOneWidget);

    await tester.pumpWidget(KeyedSubtree(
      key: const ValueKey('notebook-entry'),
      child: bench.app(start: '/carnet'),
    ));
    await tester.settle();
    await tester.tap(find.text('Copilot'));
    await tester.settle();
    expect(find.text('Copilot'), findsOneWidget);
    expect(find.byKey(const ValueKey('phone-bar')), findsOneWidget);
  });

  test('the Galaxy builds the same strengths matrix as the site', () {
    final sky = Sky.fromJson(galaxy());
    expect(sky.zones, hasLength(3));
    for (final zone in sky.zones) {
      final members = [for (final s in sky.stars) if (s.zone == zone.id) s];
      final matrix = buildMatrix(zone, members);
      expect(matrix.stars, hasLength(members.length));
      expect(matrix.leaders.length, lessThanOrEqualTo(3));
      expect(matrix.grid, hasLength(6));
      expect(matrix.yLabel, figureLabels[zone.signature]);
      for (final star in matrix.stars.values) {
        expect(star.progPct, inInclusiveRange(0, 1));
        expect(star.sigPct, inInclusiveRange(0, 1));
        expect(star.score, closeTo((star.progPct + star.sigPct) / 2, 1e-9));
      }
      for (final leader in matrix.leaders) {
        expect(matrix.leaderIds, contains(leader.star.star.player.id));
      }
    }
  });

  testWidgets('the Galaxy opens a zone matrix from the map', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /galaxy'] = (200, galaxy());
    await tester.pumpWidget(bench.app(start: '/galaxy'));
    await tester.settle();

    final sky = Sky.fromJson(galaxy());
    final zone = sky.zones.firstWhere((z) => z.position == 'Attack', orElse: () => sky.zones.first);
    final size = tester.view.physicalSize / tester.view.devicePixelRatio;
    final at = Offset(24 + zone.cx * (size.width - 48), 150 + zone.cy * (size.height - 330));
    await tester.tapAt(at);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text(zone.name), findsOneWidget);

    await tester.tap(find.text('Comparer les joueurs'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byKey(const ValueKey('matrix')), findsOneWidget);
    expect(find.textContaining('progression du ballon'), findsOneWidget);

    // another line empties the matrix: the zone card comes back
    await tester.tap(find.text('Milieu'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.byKey(const ValueKey('matrix')), findsNothing);
    expect(find.text('Comparer les joueurs'), findsOneWidget);
  });

  testWidgets('the report form walks a preset, toggles areas and posts sections', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['POST /reports'] = (201, {'id': 99, 'title': 'Note', 'playerId': null, 'chunks': 1});
    await tester.pumpWidget(bench.app(start: '/copilot?ecrire=1'));
    await tester.settle();

    final sheet = find.byType(BottomSheet);
    await tester.tap(find.descendant(of: sheet, matching: find.text('Entraînement')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    TextField title() => tester.widget<TextField>(find.descendant(of: sheet, matching: find.widgetWithText(TextField, 'Titre')));
    expect(title().controller!.text, 'Note d’entraînement — équipe');

    // an area is a chip: off, its section disappears
    await tester.scrollTo(find.text('Physique'), step: -200);
    await tester.tap(find.descendant(of: sheet, matching: find.text('Physique')));
    await tester.pump();
    final chip = tester.widget<FilterChip>(find.ancestor(of: find.text('Physique'), matching: find.byType(FilterChip)));
    expect(chip.selected, isFalse);
    await tester.scrollTo(find.text('POINTS FORTS'));
    expect(find.text('PHYSIQUE'), findsNothing);

    final contexte = find.byWidgetPredicate((w) => w is TextField && (w.decoration?.hintText?.startsWith('Ex. déplacement') ?? false));
    await tester.scrollTo(contexte, step: -200);
    await tester.enterText(contexte, 'Entraînement du mardi, très alerte.');
    await tester.pump();
    await tester.tap(find.text('Enregistrer le rapport'));
    await tester.settle();

    final posted = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/reports').single;
    final body = posted.$3 as Map;
    expect(body['title'], 'Note d’entraînement — équipe');
    expect(body['body'], contains('Contexte\n\nEntraînement du mardi, très alerte.'));
    expect(body['body'], isNot(contains('Physique')));
  });

  testWidgets('the report form refuses a body over 50 000 characters', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/copilot?ecrire=1'));
    await tester.settle();

    final sheet = find.byType(BottomSheet);
    await tester.tap(find.descendant(of: sheet, matching: find.text('Analyse complète')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    for (final start in ['Ex. déplacement', 'Ce qu’il a fait', 'Repositionnement']) {
      final field = find.byWidgetPredicate((w) => w is TextField && (w.decoration?.hintText?.startsWith(start) ?? false));
      await tester.scrollTo(field);
      await tester.enterText(field, 'a' * 20000);
      await tester.pump();
    }
    final title = find.descendant(of: sheet, matching: find.widgetWithText(TextField, 'Titre'));
    await tester.scrollTo(title, step: -300);
    await tester.enterText(title, 'Énorme rapport');
    await tester.pump();
    await tester.tap(find.text('Enregistrer le rapport'));
    await tester.pump();

    await tester.scrollTo(find.text('Le rapport dépasse 50 000 caractères, allégez-le.'));
    expect(find.text('Le rapport dépasse 50 000 caractères, allégez-le.'), findsOneWidget);
    expect(bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/reports'), isEmpty);
  });

  testWidgets('a deleted report can be restored from the snackbar', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['POST /reports'] = (201, {'id': 77, 'title': 'Kylian Mbappé — avant-centre complet', 'playerId': id('mbappe'), 'chunks': 4});
    await tester.pumpWidget(bench.app(start: '/rapports'));
    await tester.settle();
    await tester.tap(find.text('Kylian Mbappé — avant-centre complet'));
    await tester.settle();

    await tester.scrollTo(find.text('Supprimer'));
    await tester.tap(find.text('Supprimer'));
    await tester.settle();
    await tester.tap(find.descendant(of: find.byType(AlertDialog), matching: find.text('Supprimer')));
    await tester.settle();

    expect(bench.server.requests.where((r) => r.$1 == 'DELETE' && r.$2 == '/reports/1'), hasLength(1));
    expect(find.text('Rapport supprimé.'), findsOneWidget);

    await tester.tap(find.text('Annuler'));
    await tester.settle();
    final restored = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/reports').single;
    final body = restored.$3 as Map;
    expect(body['title'], 'Kylian Mbappé — avant-centre complet');
    expect(body['playerId'], id('mbappe'));
    expect(body['body'], contains('Déplacement à Villarreal'));
  });

  testWidgets('the report form says when a PDF cannot be read', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/copilot?ecrire=1'));
    await tester.settle();

    final sheet = find.byType(BottomSheet);
    await tester.scrollTo(find.descendant(of: sheet, matching: find.text('Importer un PDF')));
    await tester.tap(find.descendant(of: sheet, matching: find.text('Importer un PDF')));
    await tester.settle();

    expect(find.text('Ce PDF n’a pas pu être lu.'), findsOneWidget);
  });
}
