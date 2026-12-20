package com.scouthub.players;

/** No player with the requested Transfermarkt id. */
public class PlayerNotFoundException extends RuntimeException {

    public PlayerNotFoundException(long id) {
        super("Joueur " + id + " introuvable.");
    }
}
