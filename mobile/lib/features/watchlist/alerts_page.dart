import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/ball.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../matches/moments.dart';
import '../matches/words.dart';

const _news = {
  'VALUE_UP': 'Sa valeur monte',
  'VALUE_DOWN': 'Sa valeur baisse',
  'FORM_UP': 'Il produit davantage',
  'FORM_DOWN': 'Il produit moins',
};

/// All alerts, with quick access and mark-as-read.
class AlertsPage extends StatelessWidget {
  const AlertsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final list = Services.of(context).watchlist;
    return SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 8, 18, 8),
            child: Row(
              children: [
                IconButton(tooltip: 'Retour', onPressed: () => Navigator.of(context).maybePop(), icon: const Icon(Icons.arrow_back_rounded)),
                const SizedBox(width: 4),
                Expanded(child: Text('Alertes', style: display(30))),
                ListenableBuilder(
                  listenable: list,
                  builder: (context, _) => list.unread == 0
                      ? const SizedBox.shrink()
                      : TextButton(onPressed: () => attempt(context, list.readAll), child: const Text('Tout lire')),
                ),
              ],
            ),
          ),
          Expanded(
            child: Loader<bool>(
              load: () async {
                await list.load();
                return true;
              },
              builder: (context, _, reload) => ListenableBuilder(
                listenable: list,
                builder: (context, _) {
                  final alerts = list.alerts;
                  if (alerts.isEmpty) {
                    return RefreshIndicator(
                      onRefresh: reload,
                      color: Night.accent,
                      backgroundColor: Night.raised,
                      child: ListView(children: const [Empty(title: 'Aucune alerte', text: 'Les buts, cartons, changements de valeur et prochains matchs apparaîtront ici.')]),
                    );
                  }
                  return RefreshIndicator(
                    onRefresh: reload,
                    color: Night.accent,
                    backgroundColor: Night.raised,
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(18, 6, 18, 28),
                      itemCount: alerts.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 10),
                      itemBuilder: (context, i) => _AlertRow(alert: alerts[i]),
                    ),
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AlertRow extends StatelessWidget {
  const _AlertRow({required this.alert});
  final AlertItem alert;

  @override
  Widget build(BuildContext context) {
    final m = alert.match;
    final name = alert.playerName ?? f.club(alert.club);
    final up = alert.kind.endsWith('UP');
    final color = up ? Night.accent : Night.down;
    final leading = alert.playerId != null
        ? Avatar(face: (id: alert.playerId, name: name.isEmpty ? 'Joueur' : name), size: 44)
        : (m != null ? Crest(clubId: m.atHome ? m.homeId : m.awayId, name: name.isEmpty ? (m.atHome ? f.club(m.home) : f.club(m.away)) : name, size: 44) : null);

    return Panel(
      color: alert.read ? Night.mist.withValues(alpha: 0.55) : Night.raised,
      padding: const EdgeInsets.all(14),
      onTap: () {
        attempt(context, () => Services.of(context).watchlist.read(alert));
        if (alert.moment) {
          showMoments(context, [alert]);
          return;
        }
        if (alert.playerId != null) {
          context.push('/joueurs/${alert.playerId}');
          return;
        }
        if (m != null) {
          context.push('/matchs/${m.id}');
          return;
        }
        context.go('/matchs');
      },
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (leading != null) ...[leading, const SizedBox(width: 12)],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(name.isEmpty ? 'Alerte' : name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(16, weight: 800))),
                    if (!alert.read) Container(width: 9, height: 9, decoration: const BoxDecoration(color: Night.accent, shape: BoxShape.circle)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(_sentence(alert), style: type(13.5, color: Night.muted, height: 1.35)),
                const SizedBox(height: 6),
                Text(f.day(alert.createdAt), style: type(11.5, color: Night.muted.withValues(alpha: 0.85))),
              ],
            ),
          ),
          const SizedBox(width: 10),
          _trail(alert: alert, color: color),
        ],
      ),
    );
  }

  String _sentence(AlertItem a) {
    if (a.match != null) return sentence(a);
    final kind = _news[a.kind];
    final pct = a.changePct == null ? '' : ' (${f.signed(a.changePct!)})';
    if (kind != null) return '$kind$pct';
    return 'Nouvelle alerte';
  }
}

class _trail extends StatelessWidget {
  const _trail({required this.alert, required this.color});
  final AlertItem alert;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final m = alert.match;
    if (alert.kind == 'YELLOW' || alert.kind == 'RED') {
      return Transform.rotate(angle: 0.16, child: Container(width: 20, height: 28, decoration: BoxDecoration(color: alert.kind == 'RED' ? const Color(0xFFEF323C) : const Color(0xFFFACC15), borderRadius: BorderRadius.circular(3))));
    }
    if (alert.kind == 'GOAL') return const BallIcon(size: 30);
    if (m != null) return Text(m.played ? '${m.homeGoals}–${m.awayGoals}' : 'Bientôt', style: m.played ? display(22) : type(13, weight: 700, color: Night.accent));
    if (alert.changePct != null) return Text(f.signed(alert.changePct!), style: display(24, color: color, width: 95));
    return const Icon(Icons.chevron_right_rounded, color: Night.muted);
  }
}
