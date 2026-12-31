import 'package:flutter/material.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/money_ruler.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

/// Your price first, then ours: the fan says what the player is worth before he sees what the model says.
class PriceOpinion extends StatefulWidget {
  const PriceOpinion({super.key, required this.player});

  final Player player;

  @override
  State<PriceOpinion> createState() => _PriceOpinionState();
}

class _PriceOpinionState extends State<PriceOpinion> {
  late int _mine = Price.fromRuler(Price.toRuler(widget.player.marketValue ?? 10000000));
  bool _said = false;

  @override
  Widget build(BuildContext context) {
    final p = widget.player, market = p.marketValue, ours = p.fairValue;
    if (market == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SectionTitle('Son prix'),
          Text('Il est arrivé avec la saison en cours : sa valeur marchande n’est pas encore dans la base.', style: type(15, color: Night.muted, height: 1.45)),
        ],
      );
    }
    if (ours == null) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle('Et vous, combien ?', note: 'Le marché dit ${f.money(market)}. Tirez le curseur jusqu’à votre prix, le nôtre apparaît ensuite.'),
        Panel(
          padding: const EdgeInsets.fromLTRB(6, 16, 6, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Text(f.money(_mine), style: display(44, width: 100)),
              ),
              const SizedBox(height: 6),
              MoneyRuler(
                label: 'Votre prix pour ${p.name}',
                value: _mine,
                pin: market,
                band: _said ? (ours / 2, ours * 2) : null,
                onChanged: (v) => setState(() => _mine = v),
                onEnd: () => setState(() => _said = true),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: AnimatedSize(
                  duration: const Duration(milliseconds: 260),
                  curve: Curves.easeOutCubic,
                  alignment: Alignment.topLeft,
                  child: _said
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const SizedBox(height: 10),
                            Text(opinion(_mine, ours), style: display(21, width: 100).copyWith(height: 1.1)),
                            const SizedBox(height: 8),
                            Text(
                              'Notre modèle se trompe souvent d’un tiers : en vert, il va donc de ${f.money(ours ~/ 2)} à ${f.money(ours * 2)}. En bleu, la valeur du marché au 30 juin 2025.',
                              style: type(13.5, color: Night.muted, height: 1.45),
                            ),
                          ],
                        )
                      : Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => setState(() => _said = true), child: const Text('Voir notre estimation'))),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// What his price says next to ours.
String opinion(int mine, int ours) {
  if (mine < ours / 2) return 'Dur en affaires : nous le voyons plus près de ${f.money(ours)}.';
  if (mine > ours * 2) return 'Vous y croyez plus que nous : nous le voyons plus près de ${f.money(ours)}.';
  final gap = (mine - ours).abs() / ours;
  return gap <= 0.15 ? 'Le même œil que notre modèle : ${f.money(ours)}.' : 'Dans notre fourchette. Notre modèle dit ${f.money(ours)}.';
}
