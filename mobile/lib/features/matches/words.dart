import '../../core/format.dart' as f;
import '../../core/models.dart';

/// The day of a match, and the time once it is set.
String when(MatchInfo m) => m.kickoff == null ? '${f.nearDay(m.day)}, heure à confirmer' : '${f.nearDay(m.kickoff!)} à ${f.hour(m.kickoff!)}';

String nth(int minute) => minute == 1 ? '1re' : '${minute}e';

/// What happened, without the name: "But à la 12e contre Hull City".
String sentence(AlertItem alert) {
  final m = alert.match;
  if (m == null) return '';
  final other = f.club(m.opponent);
  if (alert.kind == 'RESULT') {
    final mine = (m.atHome ? m.homeGoals : m.awayGoals) ?? 0, theirs = (m.atHome ? m.awayGoals : m.homeGoals) ?? 0;
    return '${mine > theirs ? 'Victoire' : mine < theirs ? 'Défaite' : 'Match nul'} $mine–$theirs contre $other, ${f.nearDay(m.day)}';
  }
  if (alert.kind == 'MATCH') return '${m.atHome ? 'Reçoit' : 'Se déplace chez'} $other ${when(m)}';
  final what = switch (alert.kind) { 'GOAL' => 'But', 'YELLOW' => 'Carton jaune', _ => 'Expulsé' };
  return '$what à la ${nth(m.minute ?? 0)} contre $other';
}
