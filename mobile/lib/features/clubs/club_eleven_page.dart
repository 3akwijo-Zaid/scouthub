import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/widgets.dart';
import '../eleven/eleven_page.dart';
import '../eleven/formations.dart';

class _ElevenData {
  const _ElevenData({required this.squad, this.formation, this.teamIds});
  final List<Player> squad;
  final String? formation;
  final List<int?>? teamIds;
}

/// The real squad of a club, on the pitch.
class ClubElevenPage extends StatelessWidget {
  const ClubElevenPage({super.key, required this.id, required this.name});

  final int id;
  final String name;

  @override
  Widget build(BuildContext context) => Loader<_ElevenData>(
    load: () async {
      final api = Services.of(context).api;
      final page = await api.kept<Json>('/players', query: {'clubId': id, 'page': 0, 'size': 100, 'sort': 'minutes', 'direction': 'desc'});
      final squad = squadOf([for (final p in page['content'] as List) p as Json]);
      String? formation;
      List<int?>? teamIds;
      try {
        final payload = await api.kept<Json>('/matches/clubs/$id/latest-lineup');
        final lineups = (payload['lineups'] as List? ?? const []).cast<dynamic>();
        Map<String, dynamic>? mine;
        for (final l in lineups) {
          final m = (l as Map).cast<String, dynamic>();
          final team = (m['team'] as Map?)?.cast<String, dynamic>() ?? const {};
          // team id in payload is worldcup26 id; match by side using payload context not available here.
          // fallback: choose lineup whose players have most internalIds in squad.
        }
        // pick side with most internalId matches in squad
        final squadIds = squad.map((p) => p.id).toSet();
        int bestScore = -1;
        for (final l in lineups) {
          final m = (l as Map).cast<String, dynamic>();
          final start = (m['startXI'] as List? ?? const []);
          int score = 0;
          for (final s in start) {
            final pid = (((s as Map)['player'] as Map?)?['internalId'] as num?)?.toInt();
            if (pid != null && squadIds.contains(pid)) score++;
          }
          if (score > bestScore) { bestScore = score; mine = m; }
        }
        if (mine != null && bestScore >= 4) {
          formation = mine['formation'] as String?;
          final start = (mine['startXI'] as List? ?? const []);
          final starters = <Player>[];
          for (final s in start) {
            final pid = (((s as Map)['player'] as Map?)?['internalId'] as num?)?.toInt();
            if (pid != null && squadIds.contains(pid)) {
              try { starters.add(squad.firstWhere((p) => p.id == pid)); } catch (_) {}
            }
          }
          if (starters.length >= 7) {
            final fName = formations.containsKey(formation) ? formation! : usualFormation(squad);
            formation = fName;
            final slots = formations[fName]!;
            final placed = lineupEleven(slots, starters);
            // fill empty slots from remaining squad (by minutes) without disturbing real placements
            final used = placed.whereType<int>().toSet();
            final rest = [for (final p in squad) if (!used.contains(p.id)) p];
            for (var i = 0; i < placed.length; i++) {
              if (placed[i] != null) continue;
              final role = slots[i].role;
              Player? pick;
              var best = -1;
              for (final p in rest) {
                final sc = scoreRole(p, role);
                if (sc > best) { best = sc; pick = p; }
              }
              if (pick != null && best > 0) { placed[i] = pick.id; rest.removeWhere((p) => p.id == pick!.id); }
            }
            teamIds = placed;
          }
        }
      } on ApiError {
        // fallback to heuristic
      }
      return _ElevenData(squad: squad, formation: formation, teamIds: teamIds);
    },
    builder: (context, data, _) => data.squad.length < 11
        ? Scaffold(
            body: Empty(
              title: 'Pas assez de joueurs',
              text: 'La base n’a que ${f.plural(data.squad.length, 'joueur')} pour ce club.',
              action: FilledButton(onPressed: () => context.canPop() ? context.pop() : context.go('/onze'), child: const Text('Revenir')),
            ),
          )
        : ElevenPage(key: ValueKey(id), club: name, squad: data.squad, initialFormation: data.formation, initialTeam: data.teamIds),
  );
}

/// The most used this season first. Minutes of an earlier season do not make a starter today.
List<Player> squadOf(List<Json> found) {
  final latest = found.map((p) => p['statsSeason'] as String? ?? '').fold('', (a, b) => a.compareTo(b) >= 0 ? a : b);
  num played(Json p) => (p['statsSeason'] as String? ?? '') == latest ? p['minutes'] as num? ?? 0 : 0;
  final sorted = [...found]..sort((a, b) => played(b).compareTo(played(a)));
  return [for (final p in sorted) Player.fromJson(p)];
}
