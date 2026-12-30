import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'followed_card.dart';

const _news = {
  'VALUE_UP': 'Sa valeur monte',
  'VALUE_DOWN': 'Sa valeur baisse',
  'FORM_UP': 'Il produit davantage',
  'FORM_DOWN': 'Il produit moins',
};

/// Followed players, how far the club is with each, and what changed for them.
class WatchlistPage extends StatefulWidget {
  const WatchlistPage({super.key});

  @override
  State<WatchlistPage> createState() => _WatchlistPageState();
}

class _WatchlistPageState extends State<WatchlistPage> {
  Stage? _only;

  @override
  Widget build(BuildContext context) {
    final list = Services.of(context).watchlist;
    return SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Padding(padding: EdgeInsets.fromLTRB(18, 10, 18, 14), child: StretchTitle('Suivis', size: 34)),
          Expanded(
            child: Loader<bool>(
              load: () async {
                await list.load();
                return true;
              },
              builder: (context, _, reload) => ListenableBuilder(
                listenable: list,
                builder: (context, _) => RefreshIndicator(onRefresh: reload, color: Night.accent, backgroundColor: Night.raised, child: _content(context, list.items ?? const [], list.alerts)),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _content(BuildContext context, List<WatchItem> items, List<AlertItem> alerts) {
    if (items.isEmpty) {
      return ListView(
        children: [
          Empty(
            title: 'Vous ne suivez personne',
            text: 'Faites glisser un joueur vers la droite dans One to watch, ou touchez le maillot sur sa fiche.',
            action: FilledButton(onPressed: () => context.go('/'), child: const Text('Voir One to watch')),
          ),
        ],
      );
    }
    final fresh = [...alerts.where((a) => !a.read), ...alerts.where((a) => a.read)].take(6).toList();
    final stages = [for (final s in Stage.values) (s, items.where((i) => i.status == s).length)].where((s) => s.$2 > 0).toList();
    final only = stages.any((s) => s.$1 == _only) ? _only : null; // the last one may have moved on
    final shown = items.where((i) => only == null || i.status == only).toList();
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 0, 18, 24),
      children: [
        if (fresh.isNotEmpty)
          SizedBox(
            height: 150,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              clipBehavior: Clip.none,
              itemCount: fresh.length,
              separatorBuilder: (_, _) => const SizedBox(width: 10),
              itemBuilder: (context, i) => _alert(context, fresh[i]),
            ),
          ),
        if (stages.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Wrap(
              spacing: 8,
              children: [
                PickChip(label: 'Tous', selected: only == null, onTap: () => setState(() => _only = null)),
                for (final (s, count) in stages) PickChip(label: '${s.label} $count', selected: only == s, onTap: () => setState(() => _only = s)),
              ],
            ),
          ),
        Padding(
          padding: const EdgeInsets.only(top: 14, bottom: 10),
          child: Text('Glissez une carte à droite pour avancer d’une étape, à gauche pour écarter.', style: type(13, color: Night.muted, height: 1.4)),
        ),
        for (final (i, p) in shown.indexed)
          Rise(
            key: ValueKey(p.playerId),
            order: i.clamp(0, 8),
            child: Padding(padding: const EdgeInsets.only(bottom: 8), child: FollowedCard(item: p)),
          ),
      ],
    );
  }

  Widget _alert(BuildContext context, AlertItem alert) {
    final up = alert.kind.endsWith('UP'), color = up ? Night.accent : Night.down;
    return SizedBox(
      width: 210,
      child: Panel(
        color: alert.read ? Night.mist : Night.raised,
        padding: const EdgeInsets.all(15),
        onTap: () {
          attempt(context, () => Services.of(context).watchlist.read(alert));
          context.push('/joueurs/${alert.playerId}');
        },
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(alert.changePct == null ? '' : f.signed(alert.changePct!), style: display(30, color: color, width: 90))),
                if (!alert.read) Semantics(label: 'Nouvelle alerte', child: Container(width: 10, height: 10, decoration: const BoxDecoration(color: Night.accent, shape: BoxShape.circle))),
              ],
            ),
            const Spacer(),
            Text(alert.playerName, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(16, weight: 780)),
            Text('${_news[alert.kind] ?? 'Changement'}, ${f.day(alert.createdAt)}', maxLines: 2, overflow: TextOverflow.ellipsis, style: type(13, color: Night.muted, height: 1.35)),
          ],
        ),
      ),
    );
  }
}
