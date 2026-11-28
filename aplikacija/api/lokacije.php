<?php

// GET /v1/vrste-lokacija
function api_vrste_lokacija_popis()
{
    api_odgovor(vrste_lokacija_sve());
}
