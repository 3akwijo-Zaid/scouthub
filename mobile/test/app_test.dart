import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/models.dart';
import 'package:scouthub_mobile/features/talents/talents_page.dart';
import 'package:scouthub_mobile/features/twins/share_card.dart';
import 'package:scouthub_mobile/features/watchlist/followed_card.dart';

import 'support.dart';

/// The app used with the thumb, from end to end, on recorded answers of the API.
void main() {
  setUpAll(loadFonts);

  testWidgets('logs in, or says why not', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(() => Bench.create(loggedIn: false)))!;
    await tester.pumpWidget(bench.app());
    await tester.settle();
    expect(find.text('Continuer avec Google'), findsOneWidget);

    await tester.tap(find.text('Se connecter'));
    await tester.pump();
    expect(find.text('Saisissez votre adresse e-mail.'), findsOneWidget);

    bench.server.answers['POST /auth/login'] = (401, {'detail': 'E-mail ou mot de passe incorrect.'});
    await tester.enterText(find.byType(TextFormField).first, 'aymen@esi.ac.ma');
    await tester.enterText(find.byType(TextFormField).last, 'password1');
    await tester.tap(find.text('Se connecter'));
    await tester.settle();
    expect(find.text('E-mail ou mot de passe incorrect.'), findsOneWidget);

    bench.server.answers.clear();
    await tester.tap(find.text('Se connecter'));
    await tester.settle(6);
    expect(find.text('One to watch'), findsOneWidget);
    expect(bench.vault.value, contains('Aymen Benrbib'));
  });

  testWidgets('a talent thrown to the right is followed, to the left is not', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app());
    await tester.settle();
    final names = [for (final t in (recorded['responses'] as Map)['GET /talents']['talents'] as List) (t as Map)['name'] as String];
    expect(find.text(names[0]), findsOneWidget);

    await tester.drag(find.byType(TalentCard).last, const Offset(-260, 0));
    await tester.settle();
    expect(find.text(names[0]), findsNothing);
    expect(bench.server.requests.where((r) => r.$1 == 'PUT'), isEmpty);

    await tester.drag(find.byType(TalentCard).last, const Offset(260, 0));
    await tester.settle();
    expect(bench.server.requests.where((r) => r.$1 == 'PUT'), hasLength(1));
    expect(find.text(names[2]), findsWidgets);
  });

  testWidgets('on an iPhone, the login page asks for the server first', (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    tester.usePhone();
    final bench = (await tester.runAsync(() => Bench.create(loggedIn: false)))!;
    await tester.pumpWidget(bench.app());
    await tester.settle();

    final ask = find.text('Indiquer l’adresse du serveur');
    await tester.ensureVisible(ask);
    await tester.tap(ask);
    await tester.settle();
    await tester.enterText(find.descendant(of: find.byType(AlertDialog), matching: find.byType(TextField)), '192.168.1.20');
    await tester.tap(find.text('Utiliser'));
    await tester.settle();
    expect(find.text('Serveur : 192.168.1.20:8080'), findsOneWidget);

    // the server of the test has an id for the web only
    await tester.ensureVisible(find.text('Continuer avec Google'));
    await tester.tap(find.text('Continuer avec Google'));
    await tester.settle();
    expect(find.textContaining('GOOGLE_IOS_CLIENT_ID'), findsOneWidget);
    await tester.pump(const Duration(seconds: 8));
    debugDefaultTargetPlatformOverride = null;
  });

  testWidgets('an observation goes from the player to the server', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}'));
    await tester.settle(6);
    expect(find.text('Kylian Mbappé'), findsWidgets);

    await tester.tap(find.text('Observer ce joueur'));
    await tester.settle();
    await tester.tap(find.text('Technique'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.text('Technique'));
    await tester.pump(const Duration(milliseconds: 300));

    final save = find.text('Enregistrer l’observation');
    await tester.scrollTo(save);
    await tester.tap(save);
    await tester.pump();
    expect(find.text('Choisissez votre avis avant d’enregistrer.'), findsOneWidget);

    await tester.scrollTo(find.text('À recruter'), step: -180);
    await tester.tap(find.text('À recruter'));
    await tester.pump();
    await tester.scrollTo(save);
    await tester.pump(const Duration(seconds: 6)); // the message leaves
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(save);
    await tester.settle(6);

    final sent = bench.server.requests.where((r) => r.$1 == 'POST' && r.$2 == '/observations').single.$3 as Map;
    expect(sent, containsPair('playerId', id('mbappe')));
    expect(sent, containsPair('technique', 2));
    expect(sent, containsPair('verdict', 'SIGN'));
    expect(find.text('Observer ce joueur'), findsOneWidget);
  });

  testWidgets('a followed player pulled to the right moves one step, and back when the server refuses', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/suivis'));
    await tester.settle(6);
    final item = bench.watchlist.items!.first;
    expect(item.status, Stage.talks);

    final card = find.byType(FollowedCard).first;
    await tester.scrollTo(card);
    await tester.drag(card, const Offset(200, 0));
    await tester.settle();
    final sent = bench.server.requests.where((r) => r.$1 == 'PATCH').single;
    expect(sent.$2, '/watchlist/${item.playerId}');
    expect(sent.$3, {'status': 'SIGNED'});
    expect(bench.watchlist.items!.first.status, Stage.signed);

    bench.server.answers['PATCH /watchlist/${item.playerId}'] = (400, {'detail': 'Refusé.'});
    await tester.drag(card, const Offset(-200, 0));
    await tester.settle();
    expect(bench.watchlist.items!.first.status, Stage.signed);
    expect(find.text('Refusé.'), findsOneWidget);
    await tester.pump(const Duration(seconds: 6));
  });

  testWidgets('the line between a player and his twin follows the thumb, and the picture can be shared', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    Uint8List? shared;
    final before = sendPicture;
    sendPicture = (png, _, _) async => shared = png;
    addTearDown(() => sendPicture = before);

    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}/twin'));
    await tester.settle(6);
    double line() => tester.getCenter(find.byIcon(Icons.compare_arrows_rounded)).dx;
    expect(line(), closeTo(195, 1));
    await tester.drag(find.byIcon(Icons.compare_arrows_rounded), const Offset(-90, 0));
    await tester.pump();
    expect(line(), lessThan(130));

    await tester.tap(find.text('Partager'));
    await tester.settle(4);
    expect(find.byType(ShareCard), findsOneWidget);
    await tester.tap(find.text('Partager l’image'));
    await tester.settle(6);
    expect(shared, isNotNull);
    expect(shared!.sublist(1, 4), 'PNG'.codeUnits);
  });

  testWidgets('what was opened with the network opens again without it', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}'));
    await tester.settle(6);

    bench.server.offline = true;
    await tester.pumpWidget(KeyedSubtree(key: const ValueKey('again'), child: bench.app(start: '/joueurs/${id('mbappe')}')));
    await tester.settle(6);
    expect(find.text('Kylian Mbappé'), findsWidgets);
    expect(find.text('Son Statistical Twin'), findsOneWidget);
    expect(find.textContaining('Hors ligne'), findsWidgets);

    await tester.pumpWidget(KeyedSubtree(key: const ValueKey('search'), child: bench.app(start: '/joueurs')));
    await tester.settle(6);
    await tester.enterText(find.byType(TextField), 'mbappe');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.settle();
    expect(find.text('Kylian Mbappé'), findsOneWidget);
  });

  testWidgets('every page fits a small phone with large text, and offline says so', (tester) async {
    tester.usePhone(points: const Size(340, 640));
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    for (final path in ['/', '/joueurs', '/suivis', '/carnet', '/profil', '/observer', '/joueurs/${id('talent')}', '/joueurs/${id('mbappe')}/twin']) {
      final bench = (await tester.runAsync(Bench.create))!;
      await tester.pumpWidget(KeyedSubtree(key: ValueKey(path), child: bench.app(start: path)));
      await tester.settle();
      expect(tester.takeException(), isNull, reason: path);
    }
    final bench = (await tester.runAsync(Bench.create))!;
    bench.server.offline = true;
    await tester.pumpWidget(KeyedSubtree(key: const ValueKey('offline'), child: bench.app()));
    await tester.settle();
    expect(find.textContaining('Serveur injoignable'), findsWidgets);
  });
}
