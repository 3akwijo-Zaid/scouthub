import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/models.dart';
import 'package:scouthub_mobile/features/eleven/formations.dart';
import 'package:scouthub_mobile/features/observations/observe_page.dart';
import 'package:scouthub_mobile/features/requests/ticket.dart';
import 'package:scouthub_mobile/features/transfer/transfer.dart';
import 'package:scouthub_mobile/shared/cut_out.dart';
import 'package:scouthub_mobile/shared/stadium.dart';

import 'support.dart';

/// What the finger does: tear a ticket, carry a player, shoot him to another league.
void main() {
  setUpAll(loadFonts);

  testWidgets('a ticket torn off opens the observation it asks for', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /observation-requests'] = (200, [openRequest()]);
    await tester.pumpWidget(bench.app(start: '/carnet'));
    await tester.settle();
    expect(find.byType(Ticket), findsOneWidget);

    // not enough: the paper holds
    final stub = find.bySemanticsLabel('J’y vais, déchirer le talon');
    await tester.timedDrag(stub, const Offset(40, 0), const Duration(milliseconds: 500));
    await tester.settle();
    expect(find.byType(ObservePage), findsNothing);

    await tester.timedDrag(stub, const Offset(230, 30), const Duration(milliseconds: 500));
    await tester.settle(6);
    expect(find.byType(ObservePage), findsOneWidget);
    expect(find.textContaining('Son attitude quand il perd le ballon'), findsOneWidget);
  });

  testWidgets('a scout who cannot go says why', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /observation-requests'] = (200, [openRequest()]);
    await tester.pumpWidget(bench.app(start: '/carnet'));
    await tester.settle();
    await tester.tap(find.text('Je ne peux pas'));
    await tester.settle();
    await tester.enterText(find.byType(TextField), 'Je suis en voyage');
    await tester.tap(find.text('Refuser'));
    await tester.settle();
    expect(bench.server.requests.last.$2, '/observation-requests/1/decline');
    expect(find.byType(Ticket), findsNothing);
  });

  testWidgets('a player goes from the touchline to the pitch, and back', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/suivis'));
    await tester.settle();
    await tester.tap(find.text('Entrez sur le terrain'));
    await tester.settle();
    await tester.play();
    final pitch = tester.getRect(find.byType(Stadium));
    String count() => tester.widget<Text>(find.textContaining(' sur 11')).data!;
    final before = int.parse(count().split(' ').first);
    expect(before, greaterThan(2));

    // off the pitch: the centre-forward, the furthest one
    final first = find.descendant(of: find.byType(Stadium), matching: find.byType(CutOut)).first;
    final finger = await tester.startGesture(tester.getCenter(first));
    await finger.moveBy(const Offset(0, 40));
    await finger.moveTo(Offset(pitch.center.dx, pitch.bottom + 30));
    await tester.pump(const Duration(milliseconds: 60));
    await finger.up();
    await tester.settle();
    expect(int.parse(count().split(' ').first), before - 1);

    // and in again, carried from the bench
    final warming = find.byType(Draggable<int>).last;
    final hand = await tester.startGesture(tester.getCenter(warming));
    await hand.moveBy(const Offset(0, -40));
    await hand.moveTo(Offset(pitch.center.dx, pitch.top + pitch.height * 0.3));
    await tester.pump(const Duration(milliseconds: 60));
    await hand.up();
    await tester.settle();
    expect(int.parse(count().split(' ').first), greaterThanOrEqualTo(before - 1));
  });

  testWidgets('the page of a star leads to the one who comes after him', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /twins/players/${id('mbappe')}'] = (200, heir());
    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}'));
    await tester.settle();
    expect(find.text('Observer ce joueur'), findsNothing);
    await tester.tap(find.text('Voir sa relève'));
    await tester.settle();
    expect(find.text('Observer ce joueur'), findsOneWidget);
  });

  testWidgets('pulled back and let go, he lands in another league', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.answers['GET /players'] = (200, leaguePlayers());
    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}/transfert'));
    await tester.settle();
    await tester.timedDrag(find.byType(CutOut), const Offset(6, 100), const Duration(milliseconds: 400));
    await tester.play();
    await tester.settle();
    expect(find.text('Le relancer'), findsOneWidget);
    expect(find.textContaining('En '), findsOneWidget);
    expect(find.textContaining(' sur 25'), findsWidgets);
  });

  test('ranks him as the web app does', () {
    Json p(int id, double goals) => {'id': id, 'position': 'Attack', 'subPosition': 'Left Winger', 'minutes': 900, 'goalsP90': goals};
    final there = [for (var i = 1; i <= 9; i++) p(i, i / 10)];
    final landing = land(p(99, 0.85), const [], there, 'IT1')!;
    expect(landing.field, 10);
    expect(landing.moves.single.rank, 2);
    expect(landing.moves.single.then, 85);
    expect(landing.moves.single.now, isNull);
    expect(land(p(99, 0.85), const [], there.take(5).toList(), 'IT1'), isNull);
  });

  test('a new formation keeps everybody close to where he stood', () {
    final from = formations['4-3-3']!, to = formations['3-5-2']!;
    final team = [for (var i = 0; i < 11; i++) i + 1];
    final next = reshape(from, team, to);
    expect(next.toSet(), team.toSet());
    expect(next.first, 1);
    for (final slots in formations.values) {
      expect(slots, hasLength(11));
    }
  });
}
