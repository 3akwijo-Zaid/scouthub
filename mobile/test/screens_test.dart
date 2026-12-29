@Tags(['screens'])
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/app.dart';

import 'support.dart';

/// Not a check: draws the pages, for the report and for whoever changes them.
/// flutter test --tags screens --update-goldens
void main() {
  setUpAll(loadFonts);

  Future<void> shoot(WidgetTester tester, String name, String path, {bool loggedIn = true, Future<void> Function()? before}) async {
    tester.usePhone();
    final bench = (await tester.runAsync(() => Bench.create(loggedIn: loggedIn)))!;
    await tester.pumpWidget(bench.app(start: path));
    await tester.settle(6);
    await before?.call();
    await expectLater(find.byType(ScoutHubApp), matchesGoldenFile('screens/$name.png'));
  }

  testWidgets('login', (t) => shoot(t, '1_connexion', '/', loggedIn: false));
  testWidgets('talents', (t) => shoot(t, '2_one_to_watch', '/'));
  testWidgets('swipe', (t) => shoot(t, '3_glisser', '/', before: () async {
    final finger = await t.startGesture(const Offset(150, 420));
    await finger.moveBy(const Offset(60, 0));
    await finger.moveBy(const Offset(70, 10));
    await t.pump(const Duration(milliseconds: 300));
    addTearDown(finger.cancel);
  }));
  testWidgets('player', (t) => shoot(t, '4_joueur', '/joueurs/${id('mbappe')}'));
  testWidgets('player, lower', (t) => shoot(t, '5_joueur_suite', '/joueurs/${id('mbappe')}', before: () async {
    await t.drag(find.byType(ListView).first, const Offset(0, -640));
    await t.settle();
  }));
  testWidgets('observe', (t) => shoot(t, '6_observer', '/joueurs/${id('talent')}', before: () async {
    await t.tap(find.text('Observer ce joueur'));
    await t.settle();
    for (final (name, taps) in [('Technique', 4), ('Vision', 5), ('Physique', 3), ('Mental', 4), ('Vitesse', 4)]) {
      for (var i = 0; i < taps; i++) {
        await t.tap(find.text(name));
        await t.pump(const Duration(milliseconds: 300));
      }
    }
    await t.pump(const Duration(milliseconds: 300));
  }));
  testWidgets('observe, lower', (t) => shoot(t, '7_observer_suite', '/joueurs/${id('talent')}', before: () async {
    await t.tap(find.text('Observer ce joueur'));
    await t.settle();
    await t.drag(find.byType(ListView).last, const Offset(0, -420));
    await t.settle(1);
    await t.tap(find.text('À recruter'));
    await t.pump(const Duration(milliseconds: 400));
  }));
  testWidgets('players', (t) => shoot(t, '8_joueurs', '/joueurs'));
  testWidgets('watchlist', (t) => shoot(t, '9_suivis', '/suivis'));
  testWidgets('notebook', (t) => shoot(t, '10_carnet', '/carnet'));
  testWidgets('profile', (t) => shoot(t, '11_profil', '/profil'));
}
