import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/features/players/price_opinion.dart';
import 'package:scouthub_mobile/shared/money_ruler.dart';

import 'support.dart';

void main() {
  setUpAll(loadFonts);

  Future<Bench> open(WidgetTester tester, String path, [void Function(Bench bench)? set]) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    set?.call(bench);
    await tester.pumpWidget(bench.app(start: path));
    await tester.settle(6);
    return bench;
  }

  int asked(Bench bench) => bench.server.requests.where((r) => r.$2 == '/twins/players/${id('mbappe')}').length;

  testWidgets('clubs are written as big as their figure, and one leads to its squad', (tester) async {
    await open(tester, '/clubs', (b) {
      b.server.answers['GET /dashboards/leagues/GB1'] = (200, league);
      b.server.answers['GET /dashboards/clubs/281'] = (200, clubFigures());
    });
    double top(String name) => tester.getTopLeft(find.text(name)).dy;
    expect(top('Manchester City'), lessThan(top('Arsenal')));
    await tester.tap(find.text('Les plus jeunes'));
    await tester.settle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Les plus chers'));
    await tester.settle();
    await tester.tap(find.text('Manchester City'));
    await tester.settle();
    expect(find.text('Voir le onze'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the finger walks along the squad', (tester) async {
    await open(tester, '/clubs/418', (b) => b.server.answers['GET /dashboards/clubs/418'] = (200, clubFigures()));
    final row = find.bySemanticsLabel('Joueurs du plus jeune au plus âgé');
    await tester.scrollTo(row);
    final box = tester.getRect(row);
    await tester.tapAt(Offset(box.left + 4, box.center.dy));
    await tester.settle();
    expect(find.text('Prénom Joueur0'), findsWidgets);
    expect(find.textContaining('17 ans'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the replacements follow the budget', (tester) async {
    final bench = await open(tester, '/joueurs/${id('mbappe')}/remplacer');
    expect(find.text('Mbappé s’en va.'), findsOneWidget);
    final before = asked(bench);
    await tester.tap(find.text('21 ans ou moins'));
    await tester.settle();
    expect(asked(bench), greaterThan(before));
    expect(tester.takeException(), isNull);
  });

  testWidgets('the glossary finds a word without its accents', (tester) async {
    await open(tester, '/glossaire');
    await tester.enterText(find.byType(TextField), 'decisive');
    await tester.settle();
    expect(find.text('Passes décisives par 90'), findsOneWidget);
    expect(find.text('Player Galaxy'), findsNothing);
  });

  test('a price keeps its place on the ruler', () {
    for (final price in [500000, 1000000, 3500000, 20000000, 200000000]) {
      expect(Price.fromRuler(Price.toRuler(price)), price);
    }
  });

  test('tells the fan how far he is from the model', () {
    expect(opinion(10000000, 100000000), startsWith('Dur en affaires'));
    expect(opinion(150000000, 40000000), startsWith('Vous y croyez plus'));
    expect(opinion(41000000, 40000000), startsWith('Le même œil'));
    expect(opinion(60000000, 40000000), startsWith('Dans notre fourchette'));
  });
}
