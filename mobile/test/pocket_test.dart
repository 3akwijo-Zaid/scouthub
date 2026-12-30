import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/core/pocket.dart';

void main() {
  late Directory home;
  late Pocket pocket;

  setUp(() => pocket = Pocket(home = Directory.systemTemp.createTempSync('pocket')));
  tearDown(() => home.deleteSync(recursive: true));

  test('gives back what it kept, until another user comes', () {
    expect(pocket.find('/players/1'), isNull);
    pocket.keep('/players/1', {'id': 1, 'name': 'Kylian Mbappé'});
    expect(Pocket(home).find('/players/1'), {'id': 1, 'name': 'Kylian Mbappé'});
    pocket.clear();
    expect(pocket.has('/players/1'), isFalse);
  });

  test('a file cut in the middle is not an answer', () {
    pocket.keepBytes('/watchlist', '[{"id": 1'.codeUnits);
    expect(pocket.find('/watchlist'), isNull);
  });

  test('finds the players it has seen, without their accents', () {
    pocket.know([
      {'id': 1, 'name': 'Kylian Mbappé', 'position': 'Attack', 'marketValue': 180000000},
      {'id': 2, 'name': 'Lamine Yamal', 'position': 'Attack', 'marketValue': 200000000},
      {'id': 3, 'name': 'Wael Mohya', 'position': 'Midfield', 'figures': [1, 2]},
    ]);
    pocket.know([{'id': 1, 'name': 'Kylian Mbappé', 'club': 'Real Madrid'}]);
    final again = Pocket(home);
    expect(again.players(name: 'mbappe').single.club, 'Real Madrid');
    expect(again.players(name: 'mbappe').single.marketValue, 180000000);
    expect(again.players(position: 'Attack').map((p) => p.name), ['Lamine Yamal', 'Kylian Mbappé']);
  });
}
