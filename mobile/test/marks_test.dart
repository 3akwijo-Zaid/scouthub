import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/models.dart';
import 'package:scouthub_mobile/features/observations/radar.dart';

import 'support.dart';

void main() {
  setUpAll(loadFonts);

  const seven = PlayerMarks(voters: 7, others: {'technique': 4.4, 'vision': 4, 'physique': 3.7, 'mental': 4.7, 'speed': 4.6});

  testWidgets('the page of a player shows my marks on the average of the others', (tester) async {
    tester.usePhone();
    final bench = (await tester.runAsync(Bench.create))!;
    sevenVotes(bench, mine: {'technique': 5, 'vision': 4, 'physique': 2, 'mental': 3, 'speed': 5});
    await tester.pumpWidget(bench.app(start: '/joueurs/${id('mbappe')}'));
    await tester.settle(6);
    await tester.scrollTo(find.textContaining('la moyenne de 7 avis'));
    expect(find.textContaining('Vous êtes plus sévère que les 7 autres'), findsOneWidget);
    expect(find.text('4,7'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the average of a corner shows once the corner is marked', (tester) async {
    tester.usePhone();
    var mine = <String, int>{};
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: StatefulBuilder(
          builder: (context, setState) => RadarInput(ratings: mine, others: seven.others, onChanged: (r) => setState(() => mine = r)),
        ),
      ),
    ));
    expect(find.textContaining('4,4'), findsNothing);
    await tester.tap(find.text('Technique'));
    await tester.pumpAndSettle();
    expect(mine, {'technique': 1});
    expect(find.textContaining('4,4'), findsOneWidget);
    expect(find.textContaining('3,7'), findsNothing);
  });

  test('says where I am furthest from the others', () {
    expect(apart({'technique': 5, 'physique': 2}, seven), 'Vous êtes plus sévère que les 7 autres pour le physique : 2 contre 3,7.');
    expect(apart({'vision': 5}, seven), 'Vous êtes plus généreux que les 7 autres pour la vision : 5 contre 4.');
    expect(apart({'technique': 4}, seven), 'Vous le voyez comme les autres.');
    expect(apart(const {}, seven), isNull);
    expect(apart({'technique': 4}, const PlayerMarks()), isNull);
  });
}
