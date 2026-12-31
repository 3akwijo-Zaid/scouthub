import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/format.dart' as f;
import 'package:scouthub_mobile/core/models.dart';
import 'package:scouthub_mobile/features/auth/pitch.dart';
import 'package:scouthub_mobile/features/matches/matches_page.dart';
import 'package:scouthub_mobile/features/matches/moments.dart';
import 'package:scouthub_mobile/features/matches/net.dart';
import 'package:scouthub_mobile/features/matches/story.dart';

import 'support.dart';

void main() {
  setUpAll(loadFonts);

  Future<Bench> open(WidgetTester tester, String path, {bool loggedIn = true}) async {
    tester.usePhone();
    final bench = (await tester.runAsync(() => Bench.create(loggedIn: loggedIn)))!;
    matchDays(bench);
    await tester.pumpWidget(bench.app(start: path));
    await tester.settle(5);
    return bench;
  }

  testWidgets('a goal of a followed player plays once, then leads to him', (tester) async {
    final bench = await open(tester, '/suivis');
    expect(find.text('BUT'), findsOneWidget);
    await tester.play(130);
    expect(find.text('Wael Mohya'), findsWidgets);
    expect(find.text('But à la 45e contre Aston Villa'), findsWidgets);

    // the next one is a card, and a tap on the last one closes
    await tester.tapAt(const Offset(330, 300));
    await tester.play(80);
    expect(find.text('JAUNE'), findsOneWidget);
    await tester.tapAt(const Offset(330, 200));
    await tester.settle();
    expect(find.byType(MomentsPage), findsNothing);

    // seen: the same news does not come back, but can be asked for
    await tester.runAsync(bench.watchlist.load);
    await tester.settle();
    expect(find.byType(MomentsPage), findsNothing);
    await tester.tap(find.text('But à la 45e contre Aston Villa'));
    await tester.settle();
    expect(find.byType(MomentsPage), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the matches of the day, and the ball rolls to another one', (tester) async {
    await open(tester, '/matchs');
    if (find.byType(MomentsPage).evaluate().isNotEmpty) {
      await tester.tap(find.text('Tout passer'));
      await tester.settle();
    }
    expect(find.text('Ils ont joué'), findsOneWidget);
    expect(find.text('hier.'), findsOneWidget);
    expect(find.byType(MatchRow), findsOneWidget);
    expect(find.text('2–5'), findsOneWidget);
    await tester.fling(find.byType(MatchRow), const Offset(-200, 0), 1200);
    await tester.play(60);
    expect(find.text('Ils jouent'), findsOneWidget);
    expect(find.text('demain.'), findsOneWidget);
    await tester.scrollTo(find.text('Vous les aurez vus débuter'));
    expect(find.text('Premier but'), findsOneWidget);
    await tester.scrollTo(find.text('Choisir une équipe'));
    expect(find.text('Liverpool'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the story of a young player under the finger', (tester) async {
    await open(tester, '/joueurs/${id('talent')}');
    await tester.scrollTo(find.text('Son histoire'));
    expect(find.text('De 1 minute contre Tottenham à 97 contre Aston Villa.'), findsOneWidget);
    expect(find.textContaining('Premier but. 97 min'), findsOneWidget);
    await tester.scrollTo(find.textContaining('Une barre par match joué')); // above the button at the bottom
    await tester.drag(find.byType(ListView).first, const Offset(0, -160));
    await tester.settle();
    final bars = tester.getRect(find.bySemanticsLabel('Temps de jeu match après match'));
    await tester.tapAt(bars.centerLeft + const Offset(4, 0));
    await tester.pump();
    expect(find.textContaining('Première apparition. 1 min'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a thrown ball goes in on the sign-in page', (tester) async {
    await open(tester, '/', loggedIn: false);
    expect(find.text('est à vous.'), findsOneWidget);
    await tester.play(100);
    final pitch = tester.getRect(find.byType(BallPitch));
    await tester.tapAt(pitch.center);
    await tester.play(10);
    expect(tester.takeException(), isNull);
  });

  test('a shot at the goal is counted, a ball in the net pushes the threads', () {
    final scene = PitchScene()..fit(const Size(390, 310));
    for (var i = 0; i < 100; i++) {
      scene.step(1 / 60);
    }
    scene.kick(scene.at);
    for (var i = 0; i < 60 && scene.goals == 0; i++) {
      scene.step(1 / 60);
    }
    expect(scene.goals, 1);

    final net = NetScene();
    for (var i = 0; i < 90; i++) {
      net.step(1 / 60);
    }
    expect(net.time, greaterThan(impact));
  });

  test('says the news like a supporter', () {
    expect(f.club('Arsenal FC'), 'Arsenal');
    expect(f.club('Società Sportiva Lazio S.p.A.'), 'Lazio');
    expect(f.nearDay(DateTime(2027, 1, 2), DateTime(2026, 12, 31)), 'samedi 2 janvier');
    expect(f.nearDay(DateTime(2026, 12, 30), DateTime(2026, 12, 31, 23)), 'hier');
    final team = AlertItem.fromJson({'id': 3, 'club': 'Liverpool FC', 'kind': 'RESULT', 'createdAt': '2026-12-31T00:00:00Z', 'read': false});
    expect(team.playerId, isNull);
    expect(team.moment, isFalse);
    expect(firstTimes([for (final m in storyOf()) PlayerMatch.fromJson(m)]).values, ['Premier but', 'Premier match entier', 'Première apparition']);
  });
}
