/**
 * Tests for Display > Hidden objects: plain names hide in every model,
 * "modelId:objectName" in that model only.
 */
import * as THREE from 'three';
import {
	parseHiddenObjectEntries,
	getHiddenObjects,
	hideObjectsByName,
	setAnchorCopies,
	setPlacedOrigin,
} from '../3d-scene-utils.js';
import { model_attachment_point } from '../3d-anchor-placement.js';

function named( name, parent ) {
	const obj = new THREE.Object3D();
	obj.name = name;
	if ( parent ) parent.add( obj );
	return obj;
}

function model( id, parent ) {
	const root = named( 'model_' + id, parent );
	root.userData.object_id = id;
	return root;
}

describe( 'parseHiddenObjectEntries', () => {
	it( 'splits plain names from model-scoped ones', () => {
		const { bare, scoped } = parseHiddenObjectEntries( [ 'bolt', '12:Handle', '12:Knob', '7 : Lid' ] );
		expect( [ ...bare ] ).toEqual( [ 'bolt' ] );
		expect( [ ...scoped.get( '12' ) ] ).toEqual( [ 'Handle', 'Knob' ] );
		expect( [ ...scoped.get( '7' ) ] ).toEqual( [ 'Lid' ] );
	} );

	it( 'keeps a name with a colon of its own as a plain name', () => {
		const { bare, scoped } = parseHiddenObjectEntries( [ 'mixamorig:Hips', 'seat:Handle' ] );
		expect( [ ...bare ] ).toEqual( [ 'mixamorig:Hips', 'seat:Handle' ] );
		expect( scoped.size ).toBe( 0 );
	} );

	it( 'ignores blanks and non-arrays', () => {
		expect( parseHiddenObjectEntries( [ '', '  ', null ] ).bare.size ).toBe( 0 );
		expect( parseHiddenObjectEntries( undefined ).bare.size ).toBe( 0 );
	} );
} );

describe( 'getHiddenObjects', () => {
	it( 'a plain name matches in every model', () => {
		const scene = new THREE.Group();
		const a = named( 'Handle', model( 12, scene ) );
		const b = named( 'Handle', model( 13, scene ) );
		expect( getHiddenObjects( scene, [ 'Handle' ] ) ).toEqual( [ a, b ] );
	} );

	it( 'a scoped name matches in its model only, every match in it', () => {
		const scene = new THREE.Group();
		const seat = model( 12, scene );
		const first = named( 'Handle', seat );
		const second = named( 'Handle', named( 'frame', seat ) );
		named( 'Handle', model( 13, scene ) );
		expect( getHiddenObjects( scene, [ '12:Handle' ] ) ).toEqual( [ first, second ] );
	} );

	it( 'matches the model by attachment id too', () => {
		const scene = new THREE.Group();
		const root = named( 'file', scene );
		root.userData.attachment_id = 99;
		const handle = named( 'Handle', root );
		expect( getHiddenObjects( scene, [ '99:Handle' ] ) ).toEqual( [ handle ] );
	} );

	it( 'skips another model hanging off this one\'s anchor', () => {
		const scene = new THREE.Group();
		const table = model( 12, scene );
		const own = named( 'Foot', table );
		const anchor = named( 'anchor', table );
		named( 'Foot', model( 13, anchor ) );
		expect( getHiddenObjects( scene, [ '12:Foot' ] ) ).toEqual( [ own ] );
	} );

	it( 'follows a part moved onto another model, and its anchor copies', () => {
		const scene = new THREE.Group();
		const legs = model( 12, scene );
		const other = model( 13, scene );
		const foot = named( 'Foot', named( 'leg', legs ) );
		const leg = foot.parent;
		other.add( leg );
		setPlacedOrigin( leg, legs );
		const copy_root = named( 'leg_copy', other );
		const copy_foot = named( 'Foot', copy_root );
		setAnchorCopies( leg, [ copy_root ], new Map( [ [ foot, [ copy_foot ] ] ] ) );

		expect( getHiddenObjects( scene, [ '12:Foot' ] ) ).toEqual( [ foot, copy_foot ] );
		// Model 13 does not own the moved leg or its copy.
		expect( getHiddenObjects( scene, [ '13:Foot' ] ) ).toEqual( [] );

		setAnchorCopies( leg, [] );
		setPlacedOrigin( leg, null );
	} );

	it( 'works when root is the model itself', () => {
		const seat = model( 12 );
		const handle = named( 'Handle', seat );
		expect( getHiddenObjects( seat, [ '12:Handle', '13:Handle' ] ) ).toEqual( [ handle ] );
	} );
} );

describe( 'hideObjectsByName', () => {
	it( 'hides plain and scoped matches, nothing else', () => {
		const scene = new THREE.Group();
		const seat = model( 12, scene );
		const legs = model( 13, scene );
		const box = named( 'product_bounding_box', legs );
		const seat_handle = named( 'Handle', seat );
		const legs_handle = named( 'Handle', legs );
		hideObjectsByName( scene, [ 'product_bounding_box', '12:Handle' ] );
		expect( box.visible ).toBe( false );
		expect( seat_handle.visible ).toBe( false );
		expect( legs_handle.visible ).toBe( true );
	} );
} );

describe( 'model_attachment_point with scoped entries', () => {
	it( 'leaves out a top-level helper named for this model only', () => {
		const leg = model( 12 );
		named( 'helper', leg ).position.set( 9, 9, 9 );
		named( 'Leg', leg ).position.set( 1, 2, 3 );
		expect( model_attachment_point( leg, [ '12:helper' ] ) ).toEqual( { x: 1, y: 2, z: 3 } );
		// Scoped to another model: the helper counts, so there is no single top-level object.
		expect( model_attachment_point( leg, [ '13:helper' ] ) ).toBeNull();
	} );
} );
