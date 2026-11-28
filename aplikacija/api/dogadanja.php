<?php

// GET /v1/vrste-dogadanja
function api_vrste_dogadanja_popis()
{
    api_odgovor(vrste_dogadanja_sve());
}
