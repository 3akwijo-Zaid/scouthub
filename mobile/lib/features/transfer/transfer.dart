import '../../core/api_client.dart';
import '../../core/models.dart';

/// The figures compared, the same as the web app.
const _figures = [
  (key: 'goalsP90', label: 'Buts'),
  (key: 'xgP90', label: 'xG'),
  (key: 'assistsP90', label: 'Passes décisives'),
  (key: 'progPassesP90', label: 'Passes progressives'),
  (key: 'progCarriesP90', label: 'Conduites progressives'),
  (key: 'dribblesP90', label: 'Dribbles réussis'),
  (key: 'tacklesP90', label: 'Tacles'),
  (key: 'interceptionsP90', label: 'Interceptions'),
];

const bigLeagues = ['FR1', 'GB1', 'ES1', 'IT1', 'L1'];
const _minutes = 450, _peers = 8;

/// One figure of a player, ranked in his league and in another. Percentiles from 1 to 99.
typedef Move = ({String label, int? now, int then, int rank});

class Landing {
  const Landing({required this.league, required this.field, required this.moves});

  final String league;

  /// Players he is ranked with, himself included.
  final int field;
  final List<Move> moves;

  /// The two figures where he would be among the best there.
  List<Move> get best => ([for (final m in moves) if (m.then >= 80) m]..sort((a, b) => b.then.compareTo(a.then))).take(2).toList();
}

double? _value(Json p, String key) => (p[key] as num?)?.toDouble();

/// Players of the same role who played enough; the whole position when the role is too rare.
List<Json> _peersOf(Json player, List<Json> league) {
  final played = [for (final p in league) if (p['id'] != player['id'] && ((p['minutes'] as num?) ?? 0) >= _minutes) p];
  final same = [for (final p in played) if (p['subPosition'] == player['subPosition']) p];
  return same.length >= _peers ? same : [for (final p in played) if (p['position'] == player['position']) p];
}

int? _percentile(double value, List<double> values) {
  if (values.length < _peers) return null;
  final below = values.where((v) => v < value).length, tied = values.where((v) => v == value).length;
  return (((below + (tied + 1) / 2) / (values.length + 1)) * 100).round().clamp(1, 99);
}

/// His season as it is, ranked among the players of [league]. Null when too few can be compared there.
Landing? land(Json player, List<Json> home, List<Json> there, String league) {
  final peers = _peersOf(player, there), own = _peersOf(player, home);
  if (peers.length < _peers) return null;
  List<double> all(List<Json> players, String key) => [for (final p in players) ?_value(p, key)];
  final moves = <Move>[];
  for (final f in _figures) {
    final value = _value(player, f.key);
    if (value == null) continue;
    final values = all(peers, f.key), then = _percentile(value, values);
    if (then == null) continue;
    moves.add((label: f.label, now: _percentile(value, all(own, f.key)), then: then, rank: values.where((v) => v > value).length + 1));
  }
  return moves.isEmpty ? null : Landing(league: league, field: peers.length + 1, moves: moves);
}

/// Every player of a position in a league: a few pages of a hundred, kept in the phone.
Future<List<Json>> playersOf(ApiClient api, String league, String position) async {
  final all = <Json>[];
  for (var page = 0; page < 6; page++) {
    final answer = await api.kept<Json>('/players', query: {'league': league, 'position': position, 'size': 100, 'page': page, 'sort': 'name'});
    final content = answer['content'] as List;
    all.addAll(content.cast<Json>());
    if (content.length < 100 || all.length >= ((answer['totalItems'] as num?) ?? 0)) break;
  }
  return all;
}
