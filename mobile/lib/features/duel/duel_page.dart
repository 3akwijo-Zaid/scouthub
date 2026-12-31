import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../players/players_page.dart';
import '../twins/twin_page.dart';

/// A player and what he did each season, the latest first; only the seasons with per-90 figures.
typedef Fighter = ({Player player, List<SeasonLine> seasons});

/// Any player against any other, each one at the season of one's choice.
class DuelPage extends StatefulWidget {
  const DuelPage({super.key, required this.id, this.against});

  final int id;
  final int? against;

  @override
  State<DuelPage> createState() => _DuelPageState();
}

class _DuelPageState extends State<DuelPage> {
  late int? _against = widget.against;

  Future<Fighter> _load(ApiClient api, int id) async {
    final player = api.kept<Json>('/players/$id'), history = api.kept<Json>('/players/$id/seasons');
    final found = Player.fromJson(await player);
    return (player: found, seasons: [for (final s in (await history)['seasons'] as List) SeasonLine.fromJson(s as Json)].where((s) => s.stats.isNotEmpty).toList());
  }

  @override
  Widget build(BuildContext context) {
    final against = _against;
    if (against == null) return Scaffold(body: _choose());
    return Scaffold(
      body: Loader<(Fighter, Fighter)>(
        key: ValueKey(against),
        load: () async {
          final api = Services.of(context).api, first = _load(api, widget.id), second = _load(api, against);
          return (await first, await second);
        },
        builder: (context, both, _) {
          final missing = [both.$1, both.$2].where((x) => x.seasons.isEmpty).firstOrNull;
          if (missing != null) {
            return Empty(
              title: 'Pas de chiffres à comparer',
              text: '${missing.player.name} n’a pas de statistiques détaillées.',
              action: FilledButton(onPressed: () => setState(() => _against = null), child: const Text('Choisir un autre joueur')),
            );
          }
          return SeasonDuel(left: both.$1, right: both.$2, onChange: () => setState(() => _against = null));
        },
      ),
    );
  }

  Widget _choose() => SafeArea(
    bottom: false,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(8, 4, 18, 12),
          child: Row(
            children: [
              IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/joueurs/${widget.id}'), icon: const Icon(Icons.arrow_back_rounded)),
              const Expanded(child: StretchTitle('Face à qui ?', size: 28)),
            ],
          ),
        ),
        Expanded(
          child: PlayerSearch(
            onPick: (p) {
              if (p.id == widget.id) {
                toast(context, 'C’est lui-même. Ses saisons se comparent sur sa fiche.');
                return;
              }
              FocusScope.of(context).unfocus();
              setState(() => _against = p.id);
            },
          ),
        ),
      ],
    ),
  );
}

class SeasonDuel extends StatefulWidget {
  const SeasonDuel({super.key, required this.left, required this.right, required this.onChange});

  final Fighter left, right;
  final VoidCallback onChange;

  @override
  State<SeasonDuel> createState() => _SeasonDuelState();
}

class _SeasonDuelState extends State<SeasonDuel> {
  int _left = 0, _right = 0;

  @override
  Widget build(BuildContext context) {
    final a = widget.left.seasons[_left], b = widget.right.seasons[_right];
    final gaps = <Gap>[
      for (final m in a.stats)
        if (m.value != null && b.stat(m.key)?.value != null)
          (key: m.key, label: m.label, mine: m.value!, his: b.stat(m.key)!.value!, lost: 0, minePct: m.percentile, hisPct: b.stat(m.key)!.percentile),
    ];
    final ahead = gaps.where((g) => g.mine > g.his).length, behind = gaps.where((g) => g.his > g.mine).length;
    return Duel(
      left: widget.left.player,
      right: widget.right.player,
      gaps: gaps,
      strengths: [for (final m in a.stats) if ((m.percentile ?? 0) >= 85) m.key],
      header: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: _season(widget.left, _left, const Color(0xFF7C9BE6), (i) => setState(() => _left = i))),
              const SizedBox(width: 12),
              Expanded(child: _season(widget.right, _right, Night.accent, (i) => setState(() => _right = i))),
            ],
          ),
          const SizedBox(height: 18),
          Text(_verdict(ahead, behind, gaps.length), style: display(23, width: 100).copyWith(height: 1.08)),
        ],
      ),
      actions: [
        FilledButton.icon(onPressed: widget.onChange, icon: const Icon(Icons.person_search_rounded), label: const Text('Adversaire')),
        OutlinedButton(onPressed: () => context.push('/joueurs/${widget.right.player.id}'), child: const Text('Voir sa fiche')),
      ],
    );
  }

  String _verdict(int ahead, int behind, int all) {
    final left = widget.left.player.name.split(' ').last, right = widget.right.player.name.split(' ').last;
    if (ahead == behind) return 'Match nul : $ahead partout sur $all statistiques.';
    return ahead > behind ? '$left est devant sur $ahead statistiques sur $all.' : '$right est devant sur $behind statistiques sur $all.';
  }

  /// One touch, one season earlier; after the oldest, back to the present.
  Widget _season(Fighter who, int at, Color color, ValueChanged<int> onTurn) {
    final many = who.seasons.length > 1, label = who.seasons[at].label;
    return Semantics(
      container: true,
      button: many,
      label: 'Saison de ${who.player.name} : $label',
      hint: many ? 'Touchez pour changer' : null,
      excludeSemantics: true,
      child: Panel(
        padding: const EdgeInsets.fromLTRB(14, 12, 10, 12),
        onTap: many
            ? () {
                HapticFeedback.selectionClick();
                onTurn((at + 1) % who.seasons.length);
              }
            : null,
        child: Row(
          children: [
            Expanded(child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: StretchTitle(label, size: 24, color: color, width: 100))),
            if (many) const Icon(Icons.unfold_more_rounded, color: Night.muted, size: 20),
          ],
        ),
      ),
    );
  }
}
