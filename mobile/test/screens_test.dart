@Tags(['screens'])
library;

import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/app.dart';
import 'package:scouthub_mobile/features/galaxy/zones.dart' show Sky;
import 'package:scouthub_mobile/features/observations/zones.dart';
import 'package:scouthub_mobile/features/watchlist/followed_card.dart';
import 'package:scouthub_mobile/shared/cut_out.dart';
import 'package:scouthub_mobile/shared/stadium.dart';

import 'support.dart';

/// Not a check: draws the pages, for the report and for whoever changes them.
/// flutter test --tags screens --update-goldens
void main() {
  setUpAll(loadFonts);

  Future<void> shoot(WidgetTester tester, String name, String path, {bool loggedIn = true, void Function(Bench bench)? set, Future<void> Function()? before}) async {
    tester.usePhone();
    final bench = (await tester.runAsync(() => Bench.create(loggedIn: loggedIn)))!;
    set?.call(bench);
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
    for (final at in const [Offset(0.62, 0.4), Offset(0.7, 0.3), Offset(0.76, 0.52), Offset(0.66, 0.6)]) {
      final pitch = t.getRect(find.byType(ZonePitch));
      await t.tapAt(pitch.topLeft + Offset(pitch.width * at.dx, min(pitch.height, 844 - pitch.top - 40) * at.dy));
      await t.pump(const Duration(milliseconds: 700));
    }
    await t.scrollTo(find.text('À recruter'));
    await t.tap(find.text('À recruter'));
    await t.pump(const Duration(milliseconds: 400));
  }));
  testWidgets('players', (t) => shoot(t, '8_joueurs', '/joueurs'));
  testWidgets('watchlist', (t) => shoot(t, '9_suivis', '/suivis'));
  testWidgets('notebook', (t) => shoot(t, '10_carnet', '/carnet'));
  testWidgets('twin', (t) => shoot(t, '12_twin', '/joueurs/${id('mbappe')}/twin'));
  testWidgets('twin, dragged', (t) => shoot(t, '13_twin_glisse', '/joueurs/${id('mbappe')}/twin', before: () async {
    await t.drag(find.byIcon(Icons.compare_arrows_rounded), const Offset(-110, 0));
    await t.pump(const Duration(milliseconds: 300));
  }));
  testWidgets('share card', (t) => shoot(t, '14_partager', '/joueurs/${id('mbappe')}/twin', before: () async {
    await t.tap(find.text('Partager'));
    await t.settle(6);
  }));
  testWidgets('followed, pulled', (t) => shoot(t, '15_suivi_glisse', '/suivis', before: () async {
    final finger = await t.startGesture(t.getCenter(find.byType(FollowedCard).at(1)));
    await finger.moveBy(const Offset(40, 0));
    await finger.moveBy(const Offset(110, 0));
    await t.pump(const Duration(milliseconds: 200));
    addTearDown(finger.cancel);
  }));
  testWidgets('followed, edited', (t) => shoot(t, '16_suivi_modifie', '/suivis', before: () async {
    await t.tap(find.byIcon(Icons.more_vert_rounded).first);
    await t.settle();
  }));
  testWidgets('poster in the air', (t) => shoot(t, '17_affiche_en_vol', '/joueurs', before: () async {
    await t.tap(find.text('Lamine Yamal'));
    await t.pump();
    await t.pump(const Duration(milliseconds: 30));
    await t.pump(const Duration(milliseconds: 200));
  }));
  testWidgets('star', (t) => shoot(t, '24_releve', '/releve?joueur=${id('mbappe')}', set: (b) {
    b.server.answers['GET /twins/players/${id('mbappe')}'] = (200, heir());
  }, before: t.settle));
  testWidgets('ticket', (t) => shoot(t, '18_demande', '/carnet', set: (b) => b.server.answers['GET /observation-requests'] = (200, [openRequest()])));
  testWidgets('ticket, half torn', (t) => shoot(t, '19_demande_dechiree', '/carnet', set: (b) => b.server.answers['GET /observation-requests'] = (200, [openRequest()]), before: () async {
    final finger = await t.startGesture(t.getCenter(find.bySemanticsLabel('J’y vais, déchirer le talon')));
    await finger.moveBy(const Offset(30, 0));
    await finger.moveBy(const Offset(76, 20));
    await t.pump(const Duration(milliseconds: 100));
    addTearDown(finger.cancel);
  }));
  testWidgets('stadium', (t) => shoot(t, '20_onze', '/suivis', before: () async {
    await t.tap(find.text('Entrez sur le terrain'));
    await t.settle();
    await t.play();
  }));
  testWidgets('stadium, carrying', (t) => shoot(t, '21_onze_porte', '/suivis', before: () async {
    await t.tap(find.text('Entrez sur le terrain'));
    await t.settle();
    await t.play();
    final finger = await t.startGesture(t.getCenter(find.descendant(of: find.byType(Stadium), matching: find.byType(CutOut)).first));
    await finger.moveBy(const Offset(0, 40));
    await finger.moveTo(const Offset(290, 420));
    await t.pump(const Duration(milliseconds: 200));
    await t.pump(const Duration(milliseconds: 200));
    addTearDown(finger.cancel);
  }));
  testWidgets('sling', (t) => shoot(t, '22_transfert_tire', '/joueurs/${id('mbappe')}/transfert', before: () async {
    final finger = await t.startGesture(t.getCenter(find.byType(CutOut)));
    await finger.moveBy(const Offset(10, 30));
    await finger.moveBy(const Offset(34, 60));
    await t.pump(const Duration(milliseconds: 300));
    addTearDown(finger.cancel);
  }));
  testWidgets('landed', (t) => shoot(t, '23_transfert', '/joueurs/${id('mbappe')}/transfert', set: (b) => b.server.answers['GET /players'] = (200, leaguePlayers()), before: () async {
    await t.timedDrag(find.byType(CutOut), const Offset(6, 100), const Duration(milliseconds: 400));
    await t.settle(10);
  }));
  testWidgets('profile', (t) => shoot(t, '11_profil', '/profil'));
  testWidgets('seasons', (t) => shoot(t, '25_saisons', '/joueurs/${id('mbappe')}', set: threeSeasons, before: () async {
    await t.scrollTo(find.text('Comparée à'));
    await t.settle();
  }));
  testWidgets('seasons, turned', (t) => shoot(t, '26_saisons_avant', '/joueurs/${id('mbappe')}', set: threeSeasons, before: () async {
    await t.scrollTo(find.text('Saison par saison'));
    await t.tap(find.text('2025–26').first);
    await t.settle();
  }));
  testWidgets('ways out', (t) => shoot(t, '27_fiche_fin', '/joueurs/${id('mbappe')}', set: threeSeasons, before: () async {
    await t.scrollTo(find.text('Son club'));
    await t.settle();
  }));
  testWidgets('duel', (t) => shoot(t, '28_duel', '/joueurs/${id('mbappe')}/duel?contre=${id('talent')}', set: threeSeasons, before: t.settle));
  testWidgets('duel, lower', (t) => shoot(t, '29_duel_suite', '/joueurs/${id('mbappe')}/duel?contre=${id('talent')}', set: threeSeasons, before: () async {
    await t.scrollTo(find.text('Chiffre contre chiffre'));
    await t.settle();
  }));
  testWidgets('duel, choice', (t) => shoot(t, '30_duel_choix', '/joueurs/${id('mbappe')}/duel'));
  testWidgets('club', (t) => shoot(t, '31_club_onze', '/clubs/418/onze?nom=Real%20Madrid', set: (b) => b.server.answers['GET /players'] = (200, clubSquad()), before: t.settle));
  testWidgets('clubs', (t) => shoot(t, '32_clubs', '/clubs', set: (b) => b.server.answers['GET /dashboards/leagues/GB1'] = (200, league)));
  testWidgets('club, figures', (t) => shoot(t, '40_club', '/clubs/418', set: (b) => b.server.answers['GET /dashboards/clubs/418'] = (200, clubFigures()), before: t.settle));
  testWidgets('price', (t) => shoot(t, '41_prix', '/joueurs/${id('mbappe')}', before: () async {
    await t.scrollTo(find.text('Voir notre estimation'));
    await t.tap(find.text('Voir notre estimation'));
    await t.settle();
  }));
  testWidgets('mission', (t) => shoot(t, '42_mission', '/joueurs/${id('mbappe')}/remplacer', before: t.settle));
  testWidgets('votes', (t) => shoot(t, '44_avis', '/joueurs/${id('mbappe')}', set: (b) => sevenVotes(b, mine: {'technique': 5, 'vision': 4, 'physique': 2, 'mental': 3, 'speed': 5}), before: () async {
    await t.scrollTo(find.textContaining('Vous êtes plus sévère'));
    await t.settle();
  }));
  testWidgets('goal', (t) => shoot(t, '45_but', '/suivis', set: matchDays, before: () => t.play(45)));
  testWidgets('goal, scorer', (t) => shoot(t, '46_but_buteur', '/suivis', set: matchDays, before: () => t.play(170)));
  testWidgets('card', (t) => shoot(t, '47_carton', '/suivis', set: matchDays, before: () async {
    await t.tapAt(const Offset(330, 300));
    await t.play(110);
  }));
  testWidgets('matches', (t) => shoot(t, '48_matchs', '/matchs', set: matchDays, before: () async {
    await t.tap(find.text('Tout passer'));
    await t.settle();
  }));
  testWidgets('story', (t) => shoot(t, '49_histoire', '/joueurs/${id('talent')}', set: matchDays, before: () async {
    await t.scrollTo(find.text('Son histoire'));
    await t.settle();
  }));
  testWidgets('glossary', (t) => shoot(t, '43_glossaire', '/glossaire', before: () async {
    await t.tap(find.text('xG par 90'));
    await t.settle();
  }));
  testWidgets('galaxy', (t) => shoot(t, '33_galaxy', '/galaxy', set: (b) => b.server.answers['GET /galaxy'] = (200, galaxy())));
  testWidgets('galaxy, close', (t) => shoot(t, '34_galaxy_joueur', '/galaxy?joueur=${id('mbappe')}', set: (b) => b.server.answers['GET /galaxy'] = (200, galaxy()), before: t.settle));
  testWidgets('galaxy, matrix', (t) => shoot(t, '35_galaxy_matrice', '/galaxy', set: (b) => b.server.answers['GET /galaxy'] = (200, galaxy()), before: () async {
    final sky = Sky.fromJson(galaxy());
    final zone = sky.zones.firstWhere((z) => z.position == 'Attack', orElse: () => sky.zones.first);
    final size = t.view.physicalSize / t.view.devicePixelRatio;
    await t.tapAt(Offset(24 + zone.cx * (size.width - 48), 150 + zone.cy * (size.height - 330)));
    await t.pump();
    await t.pump(const Duration(milliseconds: 600));
    await t.tap(find.text('Comparer les joueurs'));
    await t.pump();
    await t.pump(const Duration(milliseconds: 800));
  }));
  testWidgets('copilot', (t) => shoot(t, '36_copilot', '/copilot'));
  testWidgets('report', (t) => shoot(t, '37_rapport', '/rapports/1', before: () async {
    await t.scrollTo(find.text('AUSSI SUR CE JOUEUR'));
    await t.settle();
  }));
  testWidgets('reports', (t) => shoot(t, '38_rapports', '/rapports'));
  testWidgets('menu', (t) => shoot(t, '39_menu', '/', before: () async {
    await t.tap(find.descendant(of: find.byKey(const ValueKey('phone-bar')), matching: find.text('Menu')));
    await t.settle();
  }));
  testWidgets('report form', (t) => shoot(t, '40_rapport_formulaire', '/copilot?ecrire=1&player=${id('mbappe')}&modele=complet', before: t.settle));
}
