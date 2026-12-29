import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

const _news = {
  'VALUE_UP': 'Sa valeur monte',
  'VALUE_DOWN': 'Sa valeur baisse',
  'FORM_UP': 'Il produit davantage',
  'FORM_DOWN': 'Il produit moins',
};

/// Followed players, and what changed for them.
class WatchlistPage extends StatelessWidget {
  const WatchlistPage({super.key});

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
        if (fresh.isNotEmpty) const SizedBox(height: 16),
        for (final (i, p) in items.indexed)
          Rise(
            order: i.clamp(0, 8),
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Panel(
                padding: const EdgeInsets.all(11),
                onTap: () => context.push('/joueurs/${p.playerId}'),
                child: Row(
                  children: [
                    Avatar(face: (id: p.playerId, name: p.name), size: 54),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.name, style: type(17, weight: 760)),
                          Text([f.role(p.position), ?p.club, if (p.age != null) '${p.age} ans'].where((s) => s.isNotEmpty).join(', '), style: type(13.5, color: Night.muted, height: 1.35)),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [if (p.marketValue != null) Text(f.money(p.marketValue), style: type(14.5, weight: 760)), Delta(p.valueChangePct)],
                    ),
                  ],
                ),
              ),
            ),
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
