import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/models.dart';
import 'package:scouthub_mobile/features/clubs/club_page.dart';
import 'package:scouthub_mobile/features/eleven/formations.dart';
import 'package:scouthub_mobile/features/galaxy/galaxy_page.dart';
import 'package:scouthub_mobile/features/galaxy/zones.dart';
import 'package:scouthub_mobile/features/seasons/season_story.dart';

import 'support.dart';

void main() {
  setUpAll(loadFonts);

  Future<Bench> open(WidgetTester tester, String path, void Function(Bench bench) set) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    set(bench);
    await tester.pumpWidget(bench.app(start: path));
    await tester.settle(6);
    return bench;
  }

  testWidgets('a player has one section for all his seasons, and each one can be opened', (tester) async {
    await open(tester, '/joueurs/${id('mbappe')}', threeSeasons);
    await tester.scrollTo(find.text('Comparée à'));
    expect(find.textContaining('qu’en 2025–26'), findsOneWidget);
    expect(find.text('1\u202f518'), findsOneWidget);
    await tester.scrollTo(find.text('Saison par saison'));
    await tester.tap(find.text('2024–25').first, warnIfMissed: false);
    await tester.settle();
    await tester.tap(find.text('2025–26').first);
    await tester.settle();
    expect(find.text('2\u202f880'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('one season without details stays readable', (tester) async {
    await open(tester, '/joueurs/${id('mbappe')}', (_) {});
    await tester.scrollTo(find.text('Saison 2026–27'));
    expect(find.text('Comparée à'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('two players face each other at the season of one’s choice', (tester) async {
    await open(tester, '/joueurs/${id('mbappe')}/duel?contre=${id('talent')}', threeSeasons);
    await tester.scrollTo(find.textContaining('statistiques sur 8'));
    await tester.tap(find.bySemanticsLabel(RegExp('Saison de Kylian Mbappé : 2026–27')));
    await tester.settle();
    expect(find.text('2025–26'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a club puts its most used players on the pitch', (tester) async {
    final bench = await open(tester, '/clubs/418?nom=Real%20Madrid', (b) => b.server.answers['GET /players'] = (200, clubSquad()));
    expect(find.text('Real Madrid'), findsOneWidget);
    // a team to look at: the team made by hand is not replaced
    expect(bench.api.pocket!.find('onze'), isNull);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a star opens its card, and its neighbours lead further', (tester) async {
    await open(tester, '/galaxy?joueur=${id('mbappe')}', (b) => b.server.answers['GET /galaxy'] = (200, galaxy()));
    await tester.settle();
    expect(find.text('Kylian Mbappé'), findsOneWidget);
    expect(find.text('Ses voisins'), findsOneWidget);
    await tester.tap(find.textContaining('Avant').first);
    await tester.settle();
    expect(find.text('Kylian Mbappé'), findsNothing);
    await tester.tap(find.byTooltip('Voir toute la carte'));
    await tester.settle();
    expect(find.text('Ses voisins'), findsNothing);
    expect(find.byType(GalaxyMap), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('minutes of an earlier season do not make a starter today', () {
    final squad = squadOf([
      {'id': 1, 'name': 'Parti', 'minutes': 3000, 'statsSeason': '2024-25'},
      {'id': 2, 'name': 'Titulaire', 'minutes': 1200, 'statsSeason': '2026-27'},
      {'id': 3, 'name': 'Remplaçant', 'minutes': 300, 'statsSeason': '2026-27'},
    ]);
    expect(squad.map((p) => p.id), [2, 3, 1]);
  });

  test('the usual formation keeps the eleven most used when it can', () {
    final squad = squadOf([for (final p in clubSquad()['content'] as List) p as Json]);
    final team = firstEleven(formations[usualFormation(squad)]!, squad);
    expect(team.toSet(), {for (var i = 0; i < 11; i++) 700 + i});
  });

  test('says what changed between two seasons', () {
    SeasonLine line(String season, double goals, double passes) => SeasonLine(season: season, minutes: 900, stats: [
      Metric(key: 'goalsP90', label: 'Buts', value: 1, percentile: goals),
      Metric(key: 'progPassesP90', label: 'Passes progressives', value: 1, percentile: passes),
    ]);
    expect(verdict(line('2026-27', 90, 40), line('2025-26', 60, 70)), 'Mieux classé qu’en 2025–26 pour les buts. Moins bien pour les passes progressives.');
    expect(verdict(line('2026-27', 64, 70), line('2025-26', 60, 70)), 'Le même niveau qu’en 2025–26, à son poste.');
  });

  test('names the groups of the map and finds who is close', () {
    final sky = Sky.fromJson(galaxy());
    expect(sky.zones.map((z) => z.name).toSet(), hasLength(3));
    final him = sky.stars.firstWhere((s) => s.player.id == id('mbappe'));
    expect(sky.neighbours(him).every((s) => s.player.position == 'Attack'), isTrue);
    expect(plain('Mbappé  Đoković Øde'), 'mbappe  dokovic ode');
  });
}
