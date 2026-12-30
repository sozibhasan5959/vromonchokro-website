-- Header menu: "Stays" becomes "Where to Stay" (the owner's choice). A label changed in the ERP since then is left alone.
UPDATE menu_items SET label_en = 'Where to Stay', label_bn = 'কোথায় থাকবেন' WHERE location = 'header' AND parent_id IS NULL AND label_en = 'Stays';
