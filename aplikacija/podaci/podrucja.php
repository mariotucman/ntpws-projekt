<?php
// Županije i gradovi/općine (baza/teritorij.sql)

function zupanije_sve()
{
    return db_svi_retci('SELECT id, naziv FROM zupanije ORDER BY id');
}

// Svi gradovi i općine, poredani po županiji pa po nazivu (za padajući izbornik s grupama)
function gradovi_opcine_svi()
{
    return db_svi_retci('SELECT id, zupanija_id, naziv FROM gradovi_opcine ORDER BY zupanija_id, naziv');
}

// Gradovi i općine s vrstom i koordinatama sjedišta, svi ili samo iz jedne županije (za API)
function gradovi_opcine_detaljno($zupanija_id = 0)
{
    return db_svi_retci(
        'SELECT id, zupanija_id, naziv, vrsta, lat, lng FROM gradovi_opcine
         WHERE ? = 0 OR zupanija_id = ?
         ORDER BY zupanija_id, naziv',
        [(int) $zupanija_id, (int) $zupanija_id]
    );
}

// Grad/općina s koordinatama sjedišta (lat, lng)
function grad_opcina_po_id($id)
{
    return db_jedan_redak('SELECT id, zupanija_id, naziv, lat, lng FROM gradovi_opcine WHERE id = ?', [(int) $id]);
}
