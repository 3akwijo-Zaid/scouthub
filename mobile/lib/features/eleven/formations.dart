import '../../core/models.dart';
import '../../shared/stadium.dart';

Slot _s(double x, double y, String role) => (x: x, y: y, role: role);

final _keeper = _s(5, 50, 'Goalkeeper');
final _four = [_s(27, 11, 'Left-Back'), _s(23, 36, 'Centre-Back'), _s(23, 64, 'Centre-Back'), _s(27, 89, 'Right-Back')];
final _three = [_s(24, 22, 'Centre-Back'), _s(21, 50, 'Centre-Back'), _s(24, 78, 'Centre-Back')];
final _five = [_s(33, 9, 'Left-Back'), ..._three, _s(33, 91, 'Right-Back')];
final _pair = [_s(86, 34, 'Centre-Forward'), _s(86, 66, 'Centre-Forward')];
final _trident = [_s(80, 12, 'Left Winger'), _s(90, 50, 'Centre-Forward'), _s(80, 88, 'Right Winger')];
List<Slot> _wings(double x) => [_s(x, 9, 'Left-Back'), _s(x, 91, 'Right-Back')];

/// The places of each formation, in the order the finger turns them.
final formations = <String, List<Slot>>{
  '4-3-3': [_keeper, ..._four, _s(44, 50, 'Defensive Midfield'), _s(58, 26, 'Central Midfield'), _s(58, 74, 'Central Midfield'), ..._trident],
  '4-2-3-1': [_keeper, ..._four, _s(45, 34, 'Defensive Midfield'), _s(45, 66, 'Defensive Midfield'), _s(68, 12, 'Left Winger'), _s(66, 50, 'Attacking Midfield'), _s(68, 88, 'Right Winger'), _s(89, 50, 'Centre-Forward')],
  '4-4-2': [_keeper, ..._four, _s(56, 11, 'Left Midfield'), _s(50, 37, 'Central Midfield'), _s(50, 63, 'Central Midfield'), _s(56, 89, 'Right Midfield'), ..._pair],
  '4-3-1-2': [_keeper, ..._four, _s(51, 22, 'Central Midfield'), _s(43, 50, 'Defensive Midfield'), _s(51, 78, 'Central Midfield'), _s(66, 50, 'Attacking Midfield'), ..._pair],
  '4-1-4-1': [_keeper, ..._four, _s(43, 50, 'Defensive Midfield'), _s(65, 11, 'Left Midfield'), _s(62, 37, 'Central Midfield'), _s(62, 63, 'Central Midfield'), _s(65, 89, 'Right Midfield'), _s(89, 50, 'Centre-Forward')],
  '4-5-1': [_keeper, ..._four, _s(62, 9, 'Left Midfield'), _s(56, 30, 'Central Midfield'), _s(46, 50, 'Defensive Midfield'), _s(56, 70, 'Central Midfield'), _s(62, 91, 'Right Midfield'), _s(87, 50, 'Centre-Forward')],
  '4-2-4': [_keeper, ..._four, _s(52, 34, 'Central Midfield'), _s(52, 66, 'Central Midfield'), _s(77, 11, 'Left Winger'), ..._pair, _s(77, 89, 'Right Winger')],
  '3-5-2': [_keeper, ..._three, ..._wings(56), _s(55, 31, 'Central Midfield'), _s(44, 50, 'Defensive Midfield'), _s(55, 69, 'Central Midfield'), ..._pair],
  '3-4-3': [_keeper, ..._three, ..._wings(55), _s(49, 36, 'Central Midfield'), _s(49, 64, 'Central Midfield'), ..._trident],
  '3-4-2-1': [_keeper, ..._three, ..._wings(54), _s(48, 36, 'Central Midfield'), _s(48, 64, 'Central Midfield'), _s(71, 30, 'Attacking Midfield'), _s(71, 70, 'Attacking Midfield'), _s(90, 50, 'Centre-Forward')],
  '5-3-2': [_keeper, ..._five, _s(60, 23, 'Central Midfield'), _s(49, 50, 'Defensive Midfield'), _s(60, 77, 'Central Midfield'), ..._pair],
  '5-4-1': [_keeper, ..._five, _s(63, 12, 'Left Midfield'), _s(53, 37, 'Central Midfield'), _s(53, 63, 'Central Midfield'), _s(63, 88, 'Right Midfield'), _s(87, 50, 'Centre-Forward')],
};

const _lines = {
  'Goalkeeper': 'Goalkeeper',
  'Left-Back': 'Defender', 'Centre-Back': 'Defender', 'Right-Back': 'Defender',
  'Defensive Midfield': 'Midfield', 'Central Midfield': 'Midfield', 'Attacking Midfield': 'Midfield', 'Left Midfield': 'Midfield', 'Right Midfield': 'Midfield',
  'Left Winger': 'Attack', 'Right Winger': 'Attack', 'Centre-Forward': 'Attack', 'Second Striker': 'Attack',
};

String _normRole(String? v) => (v ?? '').trim().toLowerCase();

bool _sameRole(String? a, String b) {
  final x = _normRole(a), y = _normRole(b);
  if (x.isEmpty) return false;
  if (x == y) return true;
  const aliases = {
    'centre forward': {'centre-forward', 'striker', 'second striker'},
    'center forward': {'centre-forward', 'striker', 'second striker'},
    'striker': {'centre-forward', 'centre forward', 'second striker'},
    'second striker': {'centre-forward', 'centre forward', 'striker', 'attacking midfield'},
    'left winger': {'left midfield', 'left wing'},
    'right winger': {'right midfield', 'right wing'},
    'left midfield': {'left winger', 'left wing', 'left-back'},
    'right midfield': {'right winger', 'right wing', 'right-back'},
    'attacking midfield': {'central midfield', 'second striker'},
    'defensive midfield': {'central midfield'},
    'central midfield': {'defensive midfield', 'attacking midfield'},
    'left-back': {'left back', 'left midfield', 'left wing-back'},
    'right-back': {'right back', 'right midfield', 'right wing-back'},
    'centre-back': {'centre back', 'center back'},
    'goalkeeper': {'keeper'},
  };
  return aliases[x]?.contains(y) == true || aliases[y]?.contains(x) == true;
}

bool _lineMatch(String? position, String slotRole) {
  final p = _normRole(position);
  final line = _lines[slotRole];
  if (p.isEmpty || line == null) return false;
  if (p == line.toLowerCase()) return true;
  // common data values
  if (line == 'Defender') return p.contains('defend') || p.contains('back');
  if (line == 'Midfield') return p.contains('midfield');
  if (line == 'Attack') return p.contains('attack') || p.contains('forward') || p.contains('wing') || p.contains('striker');
  if (line == 'Goalkeeper') return p.contains('goal');
  return false;
}

int scoreRole(Player p, String role) {
  final sub = _normRole(p.subPosition);
  final pos = _normRole(p.position);
  final target = _normRole(role);
  if (sub == target) return 100;
  if (_sameRole(p.subPosition, role)) return 80;
  if (pos == target) return 60;
  if (_sameRole(p.position, role)) return 50;
  if (_lineMatch(p.subPosition, role)) return 30;
  if (_lineMatch(p.position, role)) return 20;
  return 0;
}

/// A first team: everyone at his own role, then close role, then in his own line.
List<int?> firstEleven(List<Slot> slots, List<Player> squad) {
  final team = List<int?>.filled(slots.length, null), left = [...squad];
  void fill(bool Function(Slot slot, Player p) fits) {
    for (final (i, slot) in slots.indexed) {
      if (team[i] != null) continue;
      final at = left.indexWhere((p) => fits(slot, p));
      if (at >= 0) team[i] = left.removeAt(at).id;
    }
  }

  fill((slot, p) => _sameRole(p.subPosition, slot.role) && _normRole(p.subPosition) == _normRole(slot.role));
  fill((slot, p) => _sameRole(p.subPosition, slot.role));
  fill((slot, p) => _lineMatch(p.position, slot.role) && _lineMatch(p.subPosition, slot.role));
  fill((slot, p) => _lineMatch(p.position, slot.role));
  return team;
}

/// Place real match starters into formation slots by best role match.
List<int?> lineupEleven(List<Slot> slots, List<Player> starters) {
  final team = List<int?>.filled(slots.length, null);
  final left = [...starters];
  // assign in order of confidence so obvious matches (GK, exact role) lock first
  final order = List<int>.generate(slots.length, (i) => i)
    ..sort((a, b) {
      final sa = left.isEmpty ? 0 : left.map((p) => scoreRole(p, slots[a].role)).fold<int>(0, (m, v) => v > m ? v : m);
      final sb = left.isEmpty ? 0 : left.map((p) => scoreRole(p, slots[b].role)).fold<int>(0, (m, v) => v > m ? v : m);
      return sb.compareTo(sa);
    });
  for (final i in order) {
    if (left.isEmpty) break;
    var best = -1;
    var bestScore = -1;
    for (var j = 0; j < left.length; j++) {
      final sc = scoreRole(left[j], slots[i].role);
      if (sc > bestScore) { bestScore = sc; best = j; }
    }
    if (best >= 0 && bestScore > 0) {
      team[i] = left.removeAt(best).id;
    }
  }
  // second pass: fill remaining slots with best remaining score (even weak), never dump arbitrary players.
  for (final i in order) {
    if (team[i] != null || left.isEmpty) continue;
    var best = -1;
    var bestScore = -1000000;
    for (var j = 0; j < left.length; j++) {
      final sc = scoreRole(left[j], slots[i].role);
      if (sc > bestScore) { bestScore = sc; best = j; }
    }
    if (best >= 0) team[i] = left.removeAt(best).id;
  }
  return team;
}

/// The formation that puts the most used players on the pitch: a guess. [squad]: the most used first.
String usualFormation(List<Player> squad) {
  final order = {for (final (i, p) in squad.indexed) p.id: i};
  var best = formations.keys.first, least = double.infinity;
  for (final MapEntry(:key, value: slots) in formations.entries) {
    final team = firstEleven(slots, squad);
    var cost = 0.0;
    for (final (i, id) in team.indexed) {
      final p = squad.where((p) => p.id == id).firstOrNull;
      // a hole is worse than a substitute, and a player out of his role worse than one at home
      cost += p == null ? 60 : order[id]! + (p.subPosition == slots[i].role ? 0 : 4);
    }
    if (cost < least) {
      least = cost;
      best = key;
    }
  }
  return best;
}

/// Same people, other formation: each one takes the free place nearest to where he stood.
List<int?> reshape(List<Slot> from, List<int?> team, List<Slot> to) {
  final next = List<int?>.filled(to.length, null);
  final pairs = [
    for (final (i, id) in team.indexed)
      if (id != null)
        for (var j = 0; j < to.length; j++) (i: i, j: j, far: (from[i].x - to[j].x).abs() * 1.4 + (from[i].y - to[j].y).abs()),
  ]..sort((a, b) => a.far.compareTo(b.far));
  final placed = <int>{};
  for (final p in pairs) {
    if (next[p.j] != null || !placed.add(p.i)) continue;
    next[p.j] = team[p.i];
  }
  return next;
}
