import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../core/pocket.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

/// Players already fetched this session: a player cited by several reports is asked for once.
final _fetched = <int, Future<Player>>{};

/// "Compare Mbappé et Yamal" → the players the question is about, best match first.
///
/// Capitalised runs of one to three words are looked up in the player index; a hit counts
/// only when the player's name contains the run (or the question contains his whole name),
/// so "Donne-moi" or "Le club" never match. Capped at three players.
Future<List<Player>> playersInQuestion(ApiClient api, String question) async {
  final found = <int, Player>{};
  for (final raw in _candidates(question).take(5)) {
    final Json page;
    try {
      page = await api.get<Json>('/players', query: {'q': raw, 'size': 8, 'sort': 'marketValue', 'direction': 'desc'});
    } catch (_) {
      continue;
    }
    final cn = Pocket.plain(raw);
    for (final e in (page['content'] as List?) ?? const []) {
      if (e is! Json) continue;
      final p = Player.fromJson(e);
      final name = Pocket.plain(p.name);
      if (name.contains(cn) || cn.contains(name)) {
        found[p.id] = p;
        break;
      }
    }
    if (found.length >= 3) break;
  }
  return found.values.take(3).toList();
}

final _stop = {
  'le', 'la', 'les', 'des', 'du', 'de', 'd', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux', 'ce', 'cet', 'cette', 'ces',
  'son', 'sa', 'ses', 'qui', 'que', 'quoi', 'dont', 'est', 'sont', 'a', 'sur', 'sous', 'pour', 'par', 'avec',
  'sans', 'plus', 'moins', 'tres', 'bien', 'mal', 'aussi', 'surtout', 'souvent', 'toujours', 'jamais', 'encore',
  'deja', 'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles', 'moi', 'toi', 'lui', 'mon', 'ton',
  'notre', 'votre', 'leur', 'leurs', 'donne', 'donner', 'montre', 'montrez', 'parle', 'parlez', 'compare',
  'comparer', 'liste', 'listez', 'cite', 'citez', 'explique', 'expliquez', 'decris', 'decrivez', 'raconte',
  'raconter', 'resume', 'resumer', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'pourquoi', 'combien',
  'match', 'matchs', 'jeu', 'joueur', 'joueurs', 'equipe', 'equipes', 'club', 'clubs', 'saison', 'carriere',
  'profil', 'notes', 'rapport', 'rapports', 'point', 'points', 'force', 'forces', 'limite', 'limites',
};

/// Capitalised runs of one to three words, longest first, without sentence starters.
/// A name word is a capital, letters, then 'x / -x chunks that start uppercase:
/// "Donne-moi" stays "Donne" (a stopword), "Jean-Luc" and "O'Neill" stay whole.
List<String> _candidates(String text) {
  final word = r"\p{Lu}\p{L}*(?:['’\-]\p{Lu}\p{L}*)*";
  final re = RegExp('(?<![\\p{L}\\p{N}])($word(?:[ \\t]+$word){0,2})', unicode: true);
  final before = RegExp(r'[\p{L}\p{N}]', unicode: true);
  final out = <String>[];
  for (final m in re.allMatches(text)) {
    if (m.start > 0 && before.hasMatch(text[m.start - 1])) continue;
    // "Compare Mbappé" is one run: drop leading stopwords until a name is left
    final words = m.group(1)!.split(RegExp('[ \\t]+'));
    while (words.length > 1 && _stop.contains(Pocket.plain(words.first))) {
      words.removeAt(0);
    }
    final raw = words.join(' ');
    final norm = Pocket.plain(raw);
    if (norm.length < 3 || _stop.contains(norm) || out.any((c) => Pocket.plain(c) == norm)) continue;
    out.add(raw);
  }
  out.sort((a, b) => b.length.compareTo(a.length));
  return out;
}

/// A compact player card: photo, name, role and club. Opens his page.
class PlayerCard extends StatelessWidget {
  const PlayerCard({super.key, required this.player, this.compact = false});

  final Player player;

  /// Smaller padding for tight spots (inside a source card).
  final bool compact;

  @override
  Widget build(BuildContext context) => Panel(
    color: Night.mist.withValues(alpha: 0.5),
    padding: EdgeInsets.fromLTRB(compact ? 10 : 12, compact ? 8 : 10, compact ? 10 : 12, compact ? 8 : 10),
    onTap: () => context.push('/joueurs/${player.id}'),
    child: Row(
      children: [
        Avatar(face: (id: player.id, name: player.name), size: compact ? 36 : 42),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(player.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(compact ? 13.5 : 14, weight: 750, height: 1.15)),
              Text(_line(player), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12, color: Night.muted)),
            ],
          ),
        ),
        const SizedBox(width: 6),
        Icon(Icons.chevron_right_rounded, size: 18, color: Night.muted),
      ],
    ),
  );
}

/// The player behind a report citation: fetched once, then the same card.
class SourcePlayerCard extends StatefulWidget {
  const SourcePlayerCard({super.key, required this.id});

  final int id;

  @override
  State<SourcePlayerCard> createState() => _SourcePlayerCardState();
}

class _SourcePlayerCardState extends State<SourcePlayerCard> {
  @override
  Widget build(BuildContext context) => Loader<Player>(
    load: () => _fetched.putIfAbsent(
      widget.id,
      () => Services.of(context).api.kept<Json>('/players/${widget.id}').then(Player.fromJson),
    ),
    waiting: const SizedBox.shrink(),
    builder: (context, player, _) => PlayerCard(player: player, compact: true),
  );
}

String _line(Player p) => [
  f.role(p.role),
  p.club ?? '',
  p.age != null ? '${p.age} ans' : '',
].where((s) => s.isNotEmpty).join(' · ');
