import 'package:flutter/material.dart';

import 'shared/ground.dart';
import 'shared/theme.dart';
import 'shared/widgets.dart';

/// A destination in the full-screen phone menu. The order follows the web menu,
/// with the mobile-only scout tools kept close to the pages they belong to.
class AppMenuDestination {
  const AppMenuDestination({required this.route, required this.title, required this.subtitle, required this.icon});

  final String route;
  final String title;
  final String subtitle;
  final IconData icon;
}

const appMenuDestinations = [
  AppMenuDestination(route: '/matchs', title: 'Matchs', subtitle: 'Résultats, buteurs et prochains matchs', icon: Icons.sports_soccer_rounded),
  AppMenuDestination(route: '/releve', title: 'La relève', subtitle: 'Votre star, et le jeune qui joue comme lui', icon: Icons.auto_awesome_rounded),
  AppMenuDestination(route: '/', title: 'One to watch', subtitle: 'Les moins de 18 ans qui jouent déjà', icon: Icons.local_fire_department_rounded),
  AppMenuDestination(route: '/joueurs', title: 'Joueurs', subtitle: 'Chercher par poste, âge, championnat', icon: Icons.search_rounded),
  AppMenuDestination(route: '/galaxy', title: 'Player Galaxy', subtitle: 'La carte des styles de jeu', icon: Icons.scatter_plot_rounded),
  AppMenuDestination(route: '/suivis', title: 'Shortlist', subtitle: 'Les joueurs suivis, les alertes et le onze', icon: Icons.checkroom_rounded),
  AppMenuDestination(route: '/alertes', title: 'Alertes', subtitle: 'Buts, cartons, valeur et nouvelles de vos suivis', icon: Icons.notifications_none_rounded),
  AppMenuDestination(route: '/copilot', title: 'Copilot', subtitle: 'Interroger les rapports des scouts', icon: Icons.chat_bubble_outline_rounded),
  AppMenuDestination(route: '/rapports', title: 'Rapports', subtitle: 'Bibliothèque, écriture et import PDF', icon: Icons.library_books_rounded),
  AppMenuDestination(route: '/carnet', title: 'Carnet', subtitle: 'Observations envoyées, file d’attente et demandes', icon: Icons.menu_book_rounded),
  AppMenuDestination(route: '/onze', title: 'Votre onze', subtitle: 'Placer les suivis sur le terrain', icon: Icons.stadium_rounded),
  AppMenuDestination(route: '/clubs', title: 'Clubs et ligues', subtitle: 'Effectifs, valeur et âge des équipes', icon: Icons.account_balance_rounded),
  AppMenuDestination(route: '/profil', title: 'Mon profil', subtitle: 'Compte, rôle et réglages du téléphone', icon: Icons.person_rounded),
];

/// Opens the same all-pages menu as the web phone bar's “Menu”.
Future<void> showAppMenu(
  BuildContext context, {
  required String currentLocation,
  required ValueChanged<String> onNavigate,
  required int waiting,
  required int toSee,
}) {
  return Navigator.of(context, rootNavigator: true).push<void>(
    PageRouteBuilder<void>(
      opaque: false,
      barrierColor: Colors.black54,
      transitionDuration: const Duration(milliseconds: 260),
      reverseTransitionDuration: const Duration(milliseconds: 200),
      pageBuilder: (_, animation, _) => FadeTransition(
        opacity: animation,
        child: _AppMenu(currentLocation: currentLocation, onNavigate: onNavigate, waiting: waiting, toSee: toSee),
      ),
    ),
  );
}

class _AppMenu extends StatelessWidget {
  const _AppMenu({required this.currentLocation, required this.onNavigate, required this.waiting, required this.toSee});

  final String currentLocation;
  final ValueChanged<String> onNavigate;
  final int waiting;
  final int toSee;

  void _select(BuildContext context, String route) {
    Navigator.of(context).pop();
    onNavigate(route);
  }

  @override
  Widget build(BuildContext context) {
    final attention = waiting + toSee;
    return Ground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 8, 10, 4),
                child: Row(
                  children: [
                    const ShirtIcon(on: true, size: 34),
                    const SizedBox(width: 10),
                    Text('ScoutHub', style: display(25)),
                    const Spacer(),
                    IconButton(
                      tooltip: 'Fermer le menu',
                      onPressed: () => Navigator.of(context).pop(),
                      style: IconButton.styleFrom(backgroundColor: Night.raised),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 8, 18, 10),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () => _select(context, '/observer'),
                    icon: const Icon(Icons.add_a_photo_rounded),
                    label: const Text('Observer un joueur'),
                    style: FilledButton.styleFrom(minimumSize: const Size(0, 54), textStyle: type(16, weight: 800)),
                  ),
                ),
              ),
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
                  children: [
                    for (final item in appMenuDestinations)
                      _MenuRow(
                        item: item,
                        current: currentLocation == item.route,
                        badge: item.route == '/carnet' && attention > 0 ? attention : null,
                        onTap: () => _select(context, item.route),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MenuRow extends StatelessWidget {
  const _MenuRow({required this.item, required this.current, required this.onTap, this.badge});

  final AppMenuDestination item;
  final bool current;
  final VoidCallback onTap;
  final int? badge;

  @override
  Widget build(BuildContext context) {
    final color = current ? Night.accent : Night.fg;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: current ? Night.accent.withValues(alpha: 0.10) : Night.mist.withValues(alpha: 0.34),
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 14, 12),
            child: Row(
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(color: current ? Night.accent : Night.raised, borderRadius: BorderRadius.circular(14)),
                  child: Icon(item.icon, color: current ? Night.bg : Night.accent, size: 23),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(child: Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(19, weight: 820, color: color))),
                          if (badge != null) ...[
                            const SizedBox(width: 8),
                            Badge(label: Text('$badge'), backgroundColor: Night.warn, textColor: Night.bg),
                          ],
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(item.subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(12.5, height: 1.3, color: Night.muted)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Icon(Icons.chevron_right_rounded, color: current ? Night.accent : Night.muted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
